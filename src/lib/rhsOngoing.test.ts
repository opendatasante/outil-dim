import test from "node:test";
import assert from "node:assert/strict";
import { parseRhsContent, serializeSmrFixedLine } from "./rhsParser";
import { auditAndAnalyzeRhs } from "./rhsAnalytics";
import { buildTemporalModel } from "./rhsTemporal";
import {
  computeOngoingSummary,
  evaluateStayThresholdGap,
  filterAndSortOngoingRows,
} from "./rhsOngoing";
import type { GnThresholdRef } from "./rhsTypes";

const SAMPLE_THRESHOLDS: Record<string, GnThresholdRef> = {
  "0109": {
    gn: "0109",
    label: "Lésions cérébrales traumatiques",
    hc: {
      P: true,
      S: true,
      T: true,
      U: true,
      seuilSejSpe: 600,
      seuilJourSpe: 30,
      seuilSejGlob: 600,
      seuilJourGlob: 30,
    },
    hdj: {
      H: true,
      I: true,
      J: true,
      K: true,
      L: false,
      seuilHaut: 150,
      seuilBas: 60,
    },
  },
  "0840": {
    gn: "0840",
    label: "Arthroses de la hanche avec implant articulaire",
    hc: {
      P: false,
      S: true,
      T: true,
      U: true,
      seuilSejSpe: 300,
      seuilJourSpe: 45,
      seuilSejGlob: 300,
      seuilJourGlob: 45,
    },
    hdj: {
      H: false,
      I: true,
      J: true,
      K: true,
      L: false,
      seuilHaut: 150,
      seuilBas: 60,
    },
  },
};

function makeFixtureLines() {
  const lines = [
    // Completed stay #1: exits in Jan 2026 (W03), 10 days
    serializeSmrFixedLine({
      finess: "750100042",
      numSejour: "DONE_JAN",
      numSemaine: "022026",
      um: "ORT01",
      dateNaissanceIso: "1950-01-01",
      sexe: "2",
      dateEntreeIso: "2026-01-05",
      dateSortieIso: "2026-01-14",
      typeHospCode: "1",
      presence: "1111111",
      avq: "332211",
      fppc: "Z501",
      mmp: "Z966",
      ae: "M161",
      das: ["I10"],
      gme: "0840SA1",
      csarActs: [{ code: "01A0101", intervenant: "22", points: 250, count: 5, lieu: "1" }],
    }),
    serializeSmrFixedLine({
      finess: "750100042",
      numSejour: "DONE_JAN",
      numSemaine: "032026",
      um: "ORT01",
      dateNaissanceIso: "1950-01-01",
      sexe: "2",
      dateEntreeIso: "2026-01-05",
      dateSortieIso: "2026-01-14",
      typeHospCode: "1",
      presence: "1110000",
      avq: "221111",
      fppc: "Z501",
      mmp: "Z966",
      ae: "M161",
      das: ["I10"],
      gme: "0840SA1",
      csarActs: [{ code: "01A0101", intervenant: "22", points: 150, count: 3, lieu: "1" }],
    }),
    // Completed stay #2: exits in Feb 2026 (W08), 20 days
    serializeSmrFixedLine({
      finess: "750100042",
      numSejour: "DONE_FEB",
      numSemaine: "062026",
      um: "ORT01",
      dateNaissanceIso: "1952-01-01",
      sexe: "1",
      dateEntreeIso: "2026-02-02",
      dateSortieIso: "2026-02-21",
      typeHospCode: "1",
      presence: "1111111",
      avq: "322211",
      fppc: "Z501",
      mmp: "Z966",
      ae: "M161",
      das: ["I10"],
      gme: "0840TA1",
      csarActs: [{ code: "01A0101", intervenant: "22", points: 250, count: 5, lieu: "1" }],
    }),
    // Ongoing stay #1: HC, close to threshold 0840 (260/300 total, 52/45 pts/j on 5 working days)
    serializeSmrFixedLine({
      finess: "750100042",
      numSejour: "ONG_CLOSE",
      numSemaine: "062026",
      um: "ORT01",
      dateNaissanceIso: "1960-01-01",
      sexe: "2",
      dateEntreeIso: "2026-02-02",
      dateSortieIso: "",
      typeHospCode: "1",
      presence: "1111100",
      avq: "322111",
      fppc: "Z501",
      mmp: "Z966",
      ae: "M161",
      das: ["I10", "E1190"],
      gme: "0840TA1",
      csarActs: [{ code: "01A0101", intervenant: "22", points: 260, count: 5, lieu: "1" }],
    }),
    // Ongoing stay #2: HC, already optimal (0840: 360 >= 300 total, 72 >= 45 pts/j)
    serializeSmrFixedLine({
      finess: "750100042",
      numSejour: "ONG_OPT",
      numSemaine: "062026",
      um: "ORT01",
      dateNaissanceIso: "1965-01-01",
      sexe: "1",
      dateEntreeIso: "2026-02-02",
      dateSortieIso: "",
      typeHospCode: "1",
      presence: "1111100",
      avq: "221111",
      fppc: "Z501",
      mmp: "Z966",
      ae: "M161",
      das: ["I10"],
      gme: "0840SA1",
      csarActs: [{ code: "01A0101", intervenant: "22", points: 360, count: 7, lieu: "1" }],
    }),
    // Ongoing stay #3: HTP, 2 venues, 240 pts total = 120 pts/venue -> missing 30 pts/venue for I (150)
    serializeSmrFixedLine({
      finess: "750100042",
      numSejour: "ONG_HTP",
      numSemaine: "062026",
      um: "HTP01",
      dateNaissanceIso: "1970-01-01",
      sexe: "2",
      dateEntreeIso: "2026-02-02",
      dateSortieIso: "",
      typeHospCode: "2",
      presence: "1010000",
      avq: "111111",
      fppc: "Z501",
      mmp: "G811",
      ae: "I633",
      das: ["I10"],
      gme: "0109JA0",
      csarActs: [{ code: "01A0101", intervenant: "22", points: 240, count: 4, lieu: "1" }],
    }),
    // Ongoing stay #4: HC without any CSAR act
    serializeSmrFixedLine({
      finess: "750100042",
      numSejour: "ONG_NOACT",
      numSemaine: "062026",
      um: "NEU01",
      dateNaissanceIso: "1955-01-01",
      sexe: "1",
      dateEntreeIso: "2026-02-02",
      dateSortieIso: "",
      typeHospCode: "1",
      presence: "1111100",
      avq: "433222",
      fppc: "Z501",
      mmp: "G811",
      ae: "I633",
      das: ["I10"],
      gme: "0109UA1",
      csarActs: [],
    }),
  ];
  return lines.join("\n");
}

test("DMS global summary excludes ongoing stays and matches completed stays only", () => {
  const parsed = parseRhsContent(makeFixtureLines(), "dms_test.rhs");
  const summary = auditAndAnalyzeRhs(parsed);

  // Only DONE_JAN (10 j) and DONE_FEB (20 j) are completed -> mean = 15 j
  assert.equal(summary.completedStaysCount, 2);
  assert.equal(summary.inProgressStays, 4);
  assert.equal(summary.dms.overall.count, 2);
  assert.equal(summary.dms.overall.mean, 15);
  assert.equal(summary.dms.overall.median, 15);
  const histTotal = summary.dmsHistogram.reduce((a, b) => a + b.total, 0);
  assert.equal(histTotal, 2);
});

test("temporal DMS groups completed stays by exit period instead of active stays", () => {
  const parsed = parseRhsContent(makeFixtureLines(), "dms_temporal.rhs");
  const summary = auditAndAnalyzeRhs(parsed);
  const monthSeries = buildTemporalModel(summary.stays, "month", "dms");

  // Jan 2026 has DONE_JAN (10 j), Feb 2026 has DONE_FEB (20 j), ongoing stays excluded
  const janSlice = monthSeries.slicesByBucket["2026-01"];
  const febSlice = monthSeries.slicesByBucket["2026-02"];
  assert.ok(janSlice && janSlice.kind === "dms");
  assert.ok(febSlice && febSlice.kind === "dms");
  assert.equal(janSlice.current.total, 1);
  assert.equal(janSlice.current.overallMean, 10);
  assert.equal(febSlice.current.total, 1);
  assert.equal(febSlice.current.overallMean, 20);
  assert.equal(monthSeries.series.find((s) => s.key === "overall")?.baseline, 15);

  const iqrSeries = buildTemporalModel(summary.stays, "month", "kpiDmsIqr");
  assert.equal(iqrSeries.series.find((s) => s.key === "median")?.baseline, 15);
});

test("evaluateStayThresholdGap detects close HC gap, optimal HC, HTP gap, and missing acts", () => {
  const parsed = parseRhsContent(makeFixtureLines(), "ongoing.rhs");
  const summary = auditAndAnalyzeRhs(parsed);

  const closeStay = summary.stays.find((s) => s.numSejour === "ONG_CLOSE")!;
  const closeEval = evaluateStayThresholdGap(closeStay, SAMPLE_THRESHOLDS);
  assert.equal(closeEval.status, "gap");
  assert.equal(closeEval.isCloseToTarget, true);
  assert.equal(closeEval.nextTarget?.missingSej, 40); // 300 - 260
  assert.equal(closeEval.nextTarget?.missingJour, 0); // 52 >= 45
  assert.equal(closeEval.nextTarget?.estimatedDaysToSej, 1);

  const optStay = summary.stays.find((s) => s.numSejour === "ONG_OPT")!;
  const optEval = evaluateStayThresholdGap(optStay, SAMPLE_THRESHOLDS);
  assert.equal(optEval.status, "optimal");
  assert.equal(optEval.optimalTarget?.reached, true);

  const htpStay = summary.stays.find((s) => s.numSejour === "ONG_HTP")!;
  const htpEval = evaluateStayThresholdGap(htpStay, SAMPLE_THRESHOLDS);
  assert.equal(htpEval.status, "gap");
  assert.equal(htpEval.intermediateTarget?.reached, true); // 120 >= 60
  assert.equal(htpEval.nextTarget?.code, "I");
  assert.equal(htpEval.nextTarget?.missingJour, 30); // 150 - 120
  assert.equal(htpEval.isCloseToTarget, true); // 120 / 150 = 80%

  const noActStay = summary.stays.find((s) => s.numSejour === "ONG_NOACT")!;
  assert.equal(evaluateStayThresholdGap(noActStay, SAMPLE_THRESHOLDS).status, "no-acts");
});

test("computeOngoingSummary computes comparisons vs global and filters/sorts cleanly", () => {
  const parsed = parseRhsContent(makeFixtureLines(), "ongoing_sum.rhs");
  const summary = auditAndAnalyzeRhs(parsed);
  const ongoing = computeOngoingSummary(summary, SAMPLE_THRESHOLDS);

  assert.equal(ongoing.total, 4);
  assert.equal(ongoing.hcCount, 3);
  assert.equal(ongoing.htpCount, 1);
  assert.equal(ongoing.completedRefCount, 2);
  assert.equal(ongoing.referenceDmsMean, 15);
  assert.equal(ongoing.gapCount, 2);
  assert.equal(ongoing.closeCount, 2);
  assert.equal(ongoing.optimalCount, 1);
  assert.equal(ongoing.noActsCount, 1);

  const closeRows = filterAndSortOngoingRows(ongoing.rows, "close", "gap", "");
  assert.equal(closeRows.length, 2);
  // ONG_CLOSE (86.7% progress) comes before ONG_HTP (80.0% progress)
  assert.equal(closeRows[0].stay.numSejour, "ONG_CLOSE");
  assert.equal(closeRows[1].stay.numSejour, "ONG_HTP");

  const searchRows = filterAndSortOngoingRows(ongoing.rows, "all", "duration", "htp");
  assert.equal(searchRows.length, 1);
  assert.equal(searchRows[0].stay.numSejour, "ONG_HTP");
});
