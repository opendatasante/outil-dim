import assert from "node:assert/strict";
import test from "node:test";
import {
  buildDafOqnComparisonRows,
  filterAndSortCompareRows,
  filterAndSortModifiedGmt,
  formatCoefPct,
  formatSignedPct,
  type FinancementGmtModified,
} from "./financementHistory";

const makeMod = (
  gmt: string,
  gme: string,
  tzf1Old: number,
  tzf1New: number,
  label: string,
  mode: "hc" | "htp" = "hc",
): FinancementGmtModified => {
  const pct = Math.round(((tzf1New - tzf1Old) / tzf1Old) * 10000) / 100;
  return {
    gmt,
    gme,
    cm: gme.slice(0, 2),
    gn: gme.slice(0, 4),
    mode,
    label,
    oldLabel: null,
    labelChanged: false,
    hasTarifChange: tzf1Old !== tzf1New,
    changes: {
      tzf1: { old: tzf1Old, new: tzf1New, delta: tzf1New - tzf1Old, deltaPct: pct },
    },
    tzbDeltaPct: mode === "hc" ? pct : null,
    tzf1DeltaPct: pct,
    szhDeltaPct: mode === "hc" ? pct : null,
  };
};

test("filterAndSortModifiedGmt filters by sector text, CM, mode and sorts by abs/desc/asc/gmt", () => {
  const rows = [
    makeMod("0100", "0121UB1", 3700, 3832, "Polyneuropathies / HC", "hc"),
    makeMod("0205", "0145KA0", 378.1, 236.46, "Autres affections / HTP", "htp"),
    makeMod("1083", "1006IA0", 290.61, 380.11, "Troubles endocriniens / HTP", "htp"),
  ];

  const byAbs = filterAndSortModifiedGmt(rows, { sort: "absDelta" });
  assert.deepEqual(
    byAbs.map((r) => r.gmt),
    ["0205", "1083", "0100"],
  );

  const byDesc = filterAndSortModifiedGmt(rows, { sort: "deltaDesc" });
  assert.equal(byDesc[0].gmt, "1083");
  assert.equal(byDesc[2].gmt, "0205");

  const onlyHtpCm01 = filterAndSortModifiedGmt(rows, { cm: "01", mode: "htp" });
  assert.deepEqual(
    onlyHtpCm01.map((r) => r.gmt),
    ["0205"],
  );

  const searchRes = filterAndSortModifiedGmt(rows, { q: "polyneuro" });
  assert.deepEqual(
    searchRes.map((r) => r.gmt),
    ["0100"],
  );
});

test("buildDafOqnComparisonRows computes exact OQN vs DAF delta gap", () => {
  const daf = [
    makeMod("0100", "0121UB1", 3723.6, 3856.34, "Polyneuropathies / HC", "hc"), // +3.56%
    makeMod("0205", "0145KA0", 378.1, 236.46, "Autres / HTP", "htp"),
  ];
  const oqn = [
    makeMod("0100", "0121UB1", 5735.49, 6193.46, "Polyneuropathies / HC", "hc"), // +7.98%
  ];

  const comp = buildDafOqnComparisonRows(daf, oqn);
  assert.equal(comp.length, 2);

  const r0100 = comp.find((r) => r.gmt === "0100")!;
  assert.equal(r0100.dafDeltaPct, 3.56);
  assert.equal(r0100.oqnDeltaPct, 7.98);
  assert.equal(r0100.gapOqnMinusDafPct, 4.42);

  const r0205 = comp.find((r) => r.gmt === "0205")!;
  assert.equal(r0205.oqnDeltaPct, null);
  assert.equal(r0205.gapOqnMinusDafPct, null);

  const sorted = filterAndSortCompareRows(comp, { sort: "absDelta" });
  assert.equal(sorted[0].gmt, "0100");
});

test("format helpers format French signed percentages and coefficients", () => {
  assert.equal(formatSignedPct(3.56), "+3,56 %");
  assert.equal(formatSignedPct(-37.46), "−37,46 %");
  assert.equal(formatSignedPct(0), "0,00 %");
  assert.equal(formatSignedPct(null), "—");
  assert.equal(formatCoefPct(0.0141), "+1,41 %");
  assert.equal(formatCoefPct(-0.0208), "−2,08 %");
});
