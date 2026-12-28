import assert from "node:assert/strict";
import test from "node:test";
import { auditAndAnalyzeRhs, buildIssuesCsv, buildStaysCsv } from "./rhsAnalytics";
import { countPresence, parseRhsContent, serializeSmrFixedLine } from "./rhsParser";
import { generateSampleRhsFile } from "./rhsSample";

test("countPresence counts total and Mon-Fri days accurately", () => {
  assert.deepEqual(countPresence("1111111"), {
    presence: "1111111",
    presenceDays: 7,
    monFriDays: 5,
  });
  assert.deepEqual(countPresence("0101010"), {
    presence: "0101010",
    presenceDays: 3,
    monFriDays: 2,
  });
  assert.deepEqual(countPresence("0000011"), {
    presence: "0000011",
    presenceDays: 2,
    monFriDays: 0,
  });
  assert.equal(countPresence("invalid").presenceDays, 0);
});

test("serializeSmrFixedLine and parseRhsContent round-trip SMR M0D line", () => {
  const line = serializeSmrFixedLine({
    finess: "750100042",
    versionFormat: "M0D",
    numSejour: "SEJ2026A",
    numSemaine: "042026",
    um: "NEU01",
    dateNaissanceIso: "1960-05-10",
    sexe: "1",
    dateEntreeIso: "2026-01-19",
    modeEntree: "6",
    dateSortieIso: "2026-01-25",
    modeSortie: "8",
    typeHospCode: "1",
    presence: "1111111",
    avq: "332211",
    fppc: "Z501",
    mmp: "G811",
    ae: "I633",
    das: ["I10", "E119"],
    csarActs: [{ code: "01A0101", intervenant: "11", points: 24.5, count: 4, lieu: "1" }],
    ccamActs: [{ code: "DEQP003", phase: "0", activite: "1" }],
    gme: "0109SB2",
    gmt: "0138",
    postChir: true,
  });

  const parsed = parseRhsContent(line, "test.txt");
  assert.equal(parsed.format, "SMR_RHS_FIXE");
  assert.equal(parsed.detectedVersion, "M0D");
  assert.equal(parsed.malformedLines, 0);
  const rec = parsed.records[0];
  assert.equal(rec.numSejour, "SEJ2026A");
  assert.equal(rec.typeHosp, "HC");
  assert.equal(rec.avqPhy, 10);
  assert.equal(rec.avqCog, 2);
  assert.equal(rec.mmp, "G811");
  assert.deepEqual(rec.das, ["I10", "E119"]);
  assert.equal(rec.csarActs[0].points, 24.5);
  assert.equal(rec.csarActs[0].count, 4);
  assert.equal(rec.ccamActs[0].code, "DEQP003");
  assert.equal(rec.gme, "0109SB2");
  assert.equal(rec.gmt, "0138");
  assert.equal(rec.postChir, true);
});

test("CSV delimited fallback parses semicolon exports", () => {
  const csv = [
    "num_sejour;semaine;type_hosp;date_entree;date_sortie;mmp;fppc;ae;das;csar;gme;avq_phy;avq_cog",
    "S001;022026;HC;2026-01-05;2026-01-19;G811;Z501;I633;I10,E119;01A0101:25;0109SB1;9;4",
    "S002;022026;HTP;2026-01-06;2026-01-16;I500;Z501;;I10;05A0101:15;0506JA0;4;2",
  ].join("\n");

  const parsed = parseRhsContent(csv, "export.csv");
  assert.equal(parsed.format, "CSV");
  assert.equal(parsed.parsedLines, 2);
  const summary = auditAndAnalyzeRhs(parsed);
  assert.equal(summary.totalStays, 2);
  assert.equal(summary.hcStays, 1);
  assert.equal(summary.htpStays, 1);
  assert.equal(summary.stays[0].das.length > 0, true);
});

test("audit detects GN2303 sev2, HTP non-A0, duplicate week, invalid dates, missing MMP, Z966 no AE", () => {
  const lines = [
    // GN 2303 avec sévérité 2
    serializeSmrFixedLine({
      finess: "750100042", numSejour: "PALL1", numSemaine: "022026",
      dateNaissanceIso: "1945-01-01", sexe: "2", dateEntreeIso: "2026-01-05", dateSortieIso: "2026-01-18",
      typeHospCode: "1", presence: "1111111", avq: "444433", fppc: "Z515", mmp: "Z515",
      gme: "2303SB2", gmt: "2304", csarActs: [{ code: "09A0101", intervenant: "51", points: 10, count: 1 }],
    }),
    // HTP avec GME non A0
    serializeSmrFixedLine({
      finess: "750100042", numSejour: "HTP1", numSemaine: "022026",
      dateNaissanceIso: "1970-01-01", sexe: "1", dateEntreeIso: "2026-01-05", dateSortieIso: "2026-01-16",
      typeHospCode: "2", presence: "0101000", avq: "111111", fppc: "Z501", mmp: "M545",
      gme: "0840SA1", gmt: "0880", csarActs: [{ code: "01A0101", intervenant: "11", points: 15, count: 2 }],
    }),
    // Doublon + Z966 sans AE + aucun CSAR
    serializeSmrFixedLine({
      finess: "750100042", numSejour: "DUP1", numSemaine: "032026",
      dateNaissanceIso: "1950-01-01", sexe: "2", dateEntreeIso: "2026-01-12", dateSortieIso: "2026-01-25",
      typeHospCode: "1", presence: "1111111", avq: "221111", fppc: "Z501", mmp: "Z966",
    }),
    serializeSmrFixedLine({
      finess: "750100042", numSejour: "DUP1", numSemaine: "032026",
      dateNaissanceIso: "1950-01-01", sexe: "2", dateEntreeIso: "2026-01-12", dateSortieIso: "2026-01-25",
      typeHospCode: "1", presence: "1111111", avq: "221111", fppc: "Z501", mmp: "Z966",
    }),
    // Sortie < entrée + MMP vide
    serializeSmrFixedLine({
      finess: "750100042", numSejour: "BAD1", numSemaine: "042026",
      dateNaissanceIso: "1960-01-01", sexe: "1", dateEntreeIso: "2026-02-10", dateSortieIso: "2026-02-01",
      typeHospCode: "1", presence: "1111100", avq: "000000", fppc: "", mmp: "",
    }),
  ];

  const parsed = parseRhsContent(lines.join("\n"), "audit.txt");
  const summary = auditAndAnalyzeRhs(parsed, {
    codeRefs: {
      cim: {
        S69: { code: "S69", displayCode: "S69", short: "Trauma", ssr: "NNN", cm: "08", cma: false, secIntent: false, usage: "" },
        Z515: { code: "Z515", displayCode: "Z51.5", short: "Palliatifs", ssr: "OOO", cm: "23", cma: false, secIntent: false, usage: "" },
        Z966: { code: "Z966", displayCode: "Z96.6", short: "Prothèse", ssr: "ONO", cm: "08", cma: false, secIntent: false, usage: "" },
        Z501: { code: "Z501", displayCode: "Z50.1", short: "Rééduc.", ssr: "OOO", cm: "", cma: false, secIntent: false, usage: "" },
        M545: { code: "M545", displayCode: "M54.5", short: "Lombalgie", ssr: "OOO", cm: "08", cma: false, secIntent: false, usage: "" },
      },
      cmaCcam: {},
    },
  });

  const ruleIds = new Set(summary.issues.map((i) => i.ruleId));
  assert.ok(ruleIds.has("GN2303_SEV2"));
  assert.ok(ruleIds.has("HTP_GME_FORMAT"));
  assert.ok(ruleIds.has("DUPLICATE_WEEK"));
  assert.ok(ruleIds.has("Z966_NO_AE"));
  assert.ok(ruleIds.has("NO_REHAB_ACTS"));
  assert.ok(ruleIds.has("INVALID_DATES"));
  assert.ok(ruleIds.has("MISSING_MMP"));
  assert.ok(ruleIds.has("MISSING_FPPC"));
  assert.ok(ruleIds.has("AVQ_INVALID"));
});

test("audit validates CIM-10 profile mismatch and potential CMA on level 1 stay", () => {
  const line = serializeSmrFixedLine({
    finess: "750100042", numSejour: "PROF1", numSemaine: "022026",
    dateNaissanceIso: "1955-01-01", sexe: "1", dateEntreeIso: "2026-01-05", dateSortieIso: "2026-01-20",
    typeHospCode: "1", presence: "1111111", avq: "221111", fppc: "Z501", mmp: "S69",
    das: ["J189", "BADCODE"], gme: "0837SA1", gmt: "0812",
    csarActs: [{ code: "01A0101", intervenant: "11", points: 20, count: 3 }],
  });

  const parsed = parseRhsContent(line, "prof.txt");
  const summary = auditAndAnalyzeRhs(parsed, {
    codeRefs: {
      cim: {
        Z501: { code: "Z501", displayCode: "Z50.1", short: "Rééduc.", ssr: "OOO", cm: "", cma: false, secIntent: false, usage: "" },
        S69: { code: "S69", displayCode: "S69", short: "Code père", ssr: "NNN", cm: "08", cma: false, secIntent: false, usage: "" },
        J189: { code: "J189", displayCode: "J18.9", short: "Pneumonie", ssr: "OOO", cm: "04", cma: true, secIntent: false, usage: "" },
      },
      cmaCcam: {},
    },
  });

  const ruleIds = new Set(summary.issues.map((i) => i.ruleId));
  assert.ok(ruleIds.has("CIM_PROFILE_MISMATCH"));
  assert.ok(ruleIds.has("CIM_UNKNOWN"));
  assert.ok(ruleIds.has("CMA_POTENTIAL"));
});

test("sample RHS dataset parses cleanly and exports valid CSVs", () => {
  const sample = generateSampleRhsFile();
  const parsed = parseRhsContent(sample.content, sample.fileName);
  assert.equal(parsed.malformedLines, 0);
  assert.ok(parsed.parsedLines > 80);

  const summary = auditAndAnalyzeRhs(parsed);
  assert.ok(summary.totalStays >= 30);
  assert.ok(summary.hcStays > 0);
  assert.ok(summary.htpStays > 0);
  assert.ok(summary.dms.overall.mean > 0);
  assert.ok(summary.quality.criticalCount > 0);
  assert.ok(summary.quality.cleanStays > 0);

  const staysCsv = buildStaysCsv(summary.stays);
  const issuesCsv = buildIssuesCsv(summary.issues);
  assert.ok(staysCsv.startsWith("\uFEFFNumSejour;"));
  assert.ok(issuesCsv.startsWith("\uFEFFGravite;"));
});
