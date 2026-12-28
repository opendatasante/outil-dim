import test from "node:test";
import assert from "node:assert/strict";
import { normCode, normSearch } from "./normalize";
import {
  computeBalneoPts,
  computeGmtValuation,
  computeTelereadaptation,
  defaultSegurIndexForSector,
  formatSegurShortLabel,
  getDailyOnlyReason,
  getPalliativeVariant,
  isDailyOnlyGmt,
  isOncEligible,
  isShortStayGmt,
  isSingleDayForfait,
  SHORT_STAY_MAX_DAYS,
  type GmtRow,
} from "./smrCalc";
import {
  evaluateGlLevel,
  extractGnCode,
  getCodingGuardsForCode,
  matchCcamEntry,
  normCcamCode,
} from "./pmsiLogic";
import type { GlRuleRow } from "./pmsiExtras";
import {
  buildCompareCsv,
  buildCompareSummary,
  findCrossoverDays,
  getGmtTypeLabel,
  parseGmeBreakdown,
} from "./smrCompare";
import { buildSimLineFromAct } from "./csarPresets";
import {
  classifyHtpGr,
  computeHcWeekdayDenominator,
  getHtpGrBands,
  parseIsoDateWeekday,
} from "./csarLogic";

const HTP_ROW: GmtRow = {
  gmt: "0004",
  gme: "0106LA0",
  label: "Tumeurs malignes du système nerveux / HTP",
  dzf: 1,
  fzf: 1,
  tzb: null,
  szb: null,
  tzf1: 219.58,
  tzf2: null,
  tzf3: null,
  szh: null,
};

const HC_21_ROW: GmtRow = {
  gmt: "0017",
  gme: "0106UA1",
  label: "Tumeurs malignes du système nerveux / HC",
  dzf: 8,
  fzf: 28,
  tzb: 1000,
  szb: 50,
  tzf1: 2000,
  tzf2: 2400,
  tzf3: 2800,
  szh: 120,
};

const WEEKLY_7002: GmtRow = {
  gmt: "7002",
  gme: "0106UA1",
  label: "Tumeurs malignes du système nerveux / HC hebdo",
  dzf: 7,
  fzf: 7,
  tzb: 1633.01,
  szb: 233.28,
  tzf1: 1633.01,
  tzf2: null,
  tzf3: null,
  szh: 233.28,
};

const PALLIATIF_2303: GmtRow = {
  gmt: "1267",
  gme: "2303TA1",
  label: "Soins palliatifs / HC",
  dzf: 90,
  fzf: 90,
  tzb: 22219.9,
  szb: 246.89,
  tzf1: 22219.9,
  tzf2: null,
  tzf3: null,
  szh: 246.89,
};

test("normCode strips dots, whitespace, dagger, and asterisk", () => {
  assert.equal(normCode(" i50.0† "), "I500");
  assert.equal(normCode("G07*"), "G07");
  assert.equal(normCode("b24 + 0"), "B24+0");
});

test("normSearch strips accents and lowercases", () => {
  assert.equal(normSearch("Insuffisance rénale aiguë"), "insuffisance renale aigue");
  assert.equal(normSearch("Diabète sucré"), "diabete sucre");
});

test("HTP single-day forfait prices per venue rather than dividing by days", () => {
  assert.equal(isSingleDayForfait(HTP_ROW), true);
  assert.equal(isSingleDayForfait(HC_21_ROW), false);

  const v5 = computeGmtValuation(HTP_ROW, 5, 1.0141);
  assert.equal(v5.unitLabel, "/ venue");
  assert.ok(Math.abs(v5.perUnitAmount - 219.58 * 1.0141) < 1e-6);
  assert.ok(Math.abs(v5.adjustedAmount - 5 * 219.58 * 1.0141) < 1e-6);
});

test("HC 21-day forfait handles 0-day, ZB, TZF1/2/3, ZH, and J90 cap + weekly 7xxx", () => {
  const d0 = computeGmtValuation(HC_21_ROW, 0, 1);
  assert.equal(d0.periodKey, "ZB");
  assert.equal(d0.baseAmount, 650); // 1000 - (8 - 1) * 50

  const zb = computeGmtValuation(HC_21_ROW, 6, 1);
  assert.equal(zb.baseAmount, 900);

  assert.equal(computeGmtValuation(HC_21_ROW, 10, 1).baseAmount, 2000);
  assert.equal(computeGmtValuation(HC_21_ROW, 16, 1).baseAmount, 2400);
  assert.equal(computeGmtValuation(HC_21_ROW, 25, 1).baseAmount, 2800);
  assert.equal(computeGmtValuation(HC_21_ROW, 30, 1).baseAmount, 3040);

  const d100 = computeGmtValuation(HC_21_ROW, 100, 1, { weeklyGmt: WEEKLY_7002 });
  assert.equal(d100.isCappedAt90, true);
  assert.equal(d100.mainDays, 90);
  assert.equal(d100.extraDaysAfter90, 10);
  const expected90 = 2800 + (90 - 28) * 120; // 10240
  assert.ok(Math.abs(d100.baseAmount - (expected90 + 10 * 233.28)) < 1e-6);
});

test("ONC supplement applies 17 EUR/day only for the 8 eligible GNs", () => {
  assert.equal(isOncEligible(HC_21_ROW), true);
  assert.equal(isOncEligible(PALLIATIF_2303), false);

  const withOnc = computeGmtValuation(HC_21_ROW, 10, 1, { oncSupplement: true });
  assert.equal(withOnc.oncBase, 170);
  assert.equal(withOnc.baseAmount, 2170);

  const pallOnc = computeGmtValuation(PALLIATIF_2303, 10, 1, { oncSupplement: true });
  assert.equal(pallOnc.oncBase, 0);
});

test("Daily-only GMT detection identifies 2303, 7xxx, and 8xxx", () => {
  assert.equal(isDailyOnlyGmt(PALLIATIF_2303), true);
  assert.equal(isDailyOnlyGmt(WEEKLY_7002), true);
  assert.equal(isDailyOnlyGmt(HTP_ROW), false);
  assert.match(getDailyOnlyReason(PALLIATIF_2303) || "", /palliatifs/i);

  const v = computeGmtValuation(PALLIATIF_2303, 10, 1);
  assert.ok(Math.abs(v.baseAmount - 2468.9) < 1e-6);
});

test("Balneotherapy PTS progressive formula matches official Notice 2024/2025 p. 25 example (150 m³)", () => {
  assert.equal(computeBalneoPts(20).eligible, false);
  assert.equal(computeBalneoPts(30).total, 12763 + 30 * 1767);
  assert.equal(computeBalneoPts(60).total, 20420 + 49 * 1767 + 11 * 993);
  assert.equal(computeBalneoPts(150).total, 30630 + 49 * 1767 + 50 * 993 + 51 * 657);
  assert.equal(computeBalneoPts(210).total, 30630 + 49 * 1767 + 50 * 993 + 100 * 657 + 11 * 558);
});

test("Telereadaptation HTP computes 1-5 reconstructed days at 2x GMT", () => {
  assert.equal(
    computeTelereadaptation({ hasZ753: false, nbActesRr: 6, nbProfTypes: 2, htpGmtTarif: 200, factor: 1 }).eligible,
    false,
  );
  assert.equal(
    computeTelereadaptation({ hasZ753: true, nbActesRr: 2, nbProfTypes: 2, htpGmtTarif: 200, factor: 1 }).eligible,
    false,
  );
  assert.equal(
    computeTelereadaptation({ hasZ753: true, nbActesRr: 6, nbProfTypes: 1, htpGmtTarif: 200, factor: 1 }).eligible,
    false,
  );
  const ok = computeTelereadaptation({ hasZ753: true, nbActesRr: 10, nbProfTypes: 2, htpGmtTarif: 200, factor: 1 });
  assert.equal(ok.reconstructedDays, 3);
  assert.equal(ok.baseAmount, 1200);
  assert.equal(
    computeTelereadaptation({ hasZ753: true, nbActesRr: 16, nbProfTypes: 3, htpGmtTarif: 200, factor: 1 }).reconstructedDays,
    5,
  );
});

test("defaultSegurIndexForSector and formatSegurShortLabel", () => {
  const coefs = [
    { label: "Etablissements mentionnés au a de l article L.162-22", value: 0.0141 },
    { label: "Etablissements mentionnés au b et c de l article L.162-22", value: -0.0208 },
    { label: "Etablissements privés à but non lucratif", value: -0.0111 },
    { label: "Etablissements privés à but lucratif", value: 0.0012 },
  ];
  assert.equal(defaultSegurIndexForSector("daf", coefs), 0);
  assert.equal(defaultSegurIndexForSector("oqn", coefs), 3);
  assert.equal(formatSegurShortLabel(coefs[0].label), "EPS (public)");
  assert.equal(formatSegurShortLabel(coefs[1].label), "EBNL ex-DAF");
  assert.equal(formatSegurShortLabel(coefs[2].label), "EBNL ex-OQN");
  assert.equal(formatSegurShortLabel(coefs[3].label), "EBL (privé luc.)");
});

test("CCAM CMA matching handles 7-char and 8-char codes", () => {
  assert.equal(normCcamCode(" ebla 003 "), "EBLA003");
  assert.equal(matchCcamEntry("EBLA003", { code: "EBLA0030", code7: "EBLA003" }), true);
  assert.equal(matchCcamEntry("EBLA0030", { code: "EBLA0030", code7: "EBLA003" }), true);
  assert.equal(matchCcamEntry("XXXX999", { code: "EBLA0030", code7: "EBLA003" }), false);
  assert.equal(extractGnCode("0112 Accidents vasculaires cérébraux"), "0112");
});

test("GL evaluator applies combined age x physical dependency rules (0109S, 0147S)", () => {
  const rule0109S: GlRuleRow = {
    gr: "0109S",
    age: { "0_3": "-", "4_12": "-", "13_17": "-", "18_60": "A", "61_70": "A", "71_75": "A", "76_80": "A", "81_85": "A", "86_plus": "A" },
    cog: { "2_6": "A", "7_8": "A" },
    phy: { "4_8": "A", "9_12": "combined", "13_16": "combined" },
    chir: { sans: "A", avec: "A" },
    combined: true,
    nbLevels: 3,
  };
  assert.equal(evaluateGlLevel(rule0109S, { age: 15, phyScore: 10, cogScore: 4, postChir: false }).pediatricWarning, true);
  assert.equal(evaluateGlLevel(rule0109S, { age: 65, phyScore: 10, cogScore: 4, postChir: false }).level, "B");
  assert.equal(evaluateGlLevel(rule0109S, { age: 75, phyScore: 10, cogScore: 4, postChir: false }).level, "A");
  assert.equal(evaluateGlLevel(rule0109S, { age: 65, phyScore: 14, cogScore: 4, postChir: false }).level, "C");
  assert.equal(evaluateGlLevel(rule0109S, { age: 75, phyScore: 14, cogScore: 4, postChir: false }).level, "B");

  const rule0147S: GlRuleRow = {
    gr: "0147S",
    age: { "0_3": "C", "4_12": "B", "13_17": "A", "18_60": "A", "61_70": "A", "71_75": "A", "76_80": "A", "81_85": "A", "86_plus": "A" },
    cog: { "2_6": "A", "7_8": "B" },
    phy: { "4_8": "A", "9_12": "B", "13_16": "combined" },
    chir: { sans: "A", avec: "A" },
    combined: true,
    nbLevels: 3,
  };
  assert.equal(evaluateGlLevel(rule0147S, { age: 78, phyScore: 14, cogScore: 4, postChir: false }).level, "C");
  assert.equal(evaluateGlLevel(rule0147S, { age: 85, phyScore: 14, cogScore: 4, postChir: false }).level, "B");
});

test("Coding guards detect dagger, Z96.6, GN 2303, Z75.3, +, and 2027 codes", () => {
  assert.ok(getCodingGuardsForCode({ code: "A170", displayCode: "A17.0", usage: "dagger" }).some((g) => g.id === "dagger"));
  assert.ok(getCodingGuardsForCode({ code: "Z966", displayCode: "Z96.6" }).some((g) => g.id === "z966"));
  assert.ok(getCodingGuardsForCode({ code: "Z515", displayCode: "Z51.5" }).some((g) => g.id === "gn2303"));
  assert.ok(getCodingGuardsForCode({ code: "Z753", displayCode: "Z75.3" }).some((g) => g.id === "z753"));
  assert.ok(getCodingGuardsForCode({ code: "B24+0", displayCode: "B24+0" }).some((g) => g.id === "plus"));
  assert.ok(getCodingGuardsForCode({ code: "Z5102", displayCode: "Z51.02" }).some((g) => g.id === "cim2027"));
});

test("Multi-GMT comparator computes ranks, deltas vs baseline, milestones, and crossover days", () => {
  const dailyHigh: GmtRow = {
    gmt: "1267",
    gme: "2303TA1",
    label: "Soins palliatifs / HC",
    dzf: 90,
    fzf: 90,
    tzb: 22219.9,
    szb: 246.89,
    tzf1: 22219.9,
    tzf2: null,
    tzf3: null,
    szh: 246.89,
  };
  const hcForfait: GmtRow = {
    gmt: "0017",
    gme: "0106UA1",
    label: "Tumeurs malignes du système nerveux / HC",
    dzf: 8,
    fzf: 28,
    tzb: 1000,
    szb: 50,
    tzf1: 2000,
    tzf2: 2400,
    tzf3: 2800,
    szh: 120,
  };
  const crosses = findCrossoverDays(dailyHigh, hcForfait, 1, { maxDay: 60 });
  assert.ok(crosses.length >= 1, "Expected dailyHigh to cross above hcForfait");
  assert.equal(crosses[0].direction, "above");
  assert.ok(crosses[0].day <= 15);

  const summary = buildCompareSummary(
    [HTP_ROW, { ...hcForfait, weeklyGmt: WEEKLY_7002 }, dailyHigh],
    `${hcForfait.gmt}-${hcForfait.gme}`,
    30,
    1.0141,
    { oncSupplement: true, transportAdjusted: 100 },
  );
  assert.equal(summary.items.length, 3);
  assert.equal(summary.hasMixedModes, true);
  const refItem = summary.items.find((i) => i.isRef)!;
  assert.equal(refItem.deltaVsRef, 0);
  assert.equal(refItem.oncEligible, true);
  assert.ok(refItem.oncAdjusted > 0);
  assert.equal(summary.items.find((i) => i.row.gmt === "1267")!.rank, 1);
  assert.equal(getGmtTypeLabel(hcForfait), "HC · Forfait 21 j (3 sem.)");
  assert.deepEqual(parseGmeBreakdown("0106SA2"), { gn: "0106", gr: "S", gl: "A", gs: "2" });

  const csv = buildCompareCsv(summary, 30, 1.0141, "daf");
  assert.match(csv, /^Indicateur;GMT 0004/);
  assert.match(csv, /\[REF\]/);
  assert.match(csv, /Jalon J90 ajusté/);
  assert.match(csv, /Variante soins palliatifs/);
});

test("Short-stay 8xxx GMT caps at 7 days with alert and never switches to 7xxx", () => {
  const short8001: GmtRow = {
    gmt: "8001",
    gme: "0106SA1",
    label: "Tumeurs malignes du système nerveux / séjours <8j avec transfert, décès",
    dzf: 7,
    fzf: 7,
    tzb: 1982.36,
    szb: 283.19,
    tzf1: 1982.36,
    tzf2: null,
    tzf3: null,
    szh: 283.19,
  };
  const weekly7000: GmtRow = {
    gmt: "7000",
    gme: "0106SA1",
    label: "Tumeurs malignes du système nerveux / HC hebdo",
    dzf: 7,
    fzf: 7,
    tzb: 2303.91,
    szb: 329.13,
    tzf1: 2303.91,
    tzf2: null,
    tzf3: null,
    szh: 329.13,
  };

  assert.equal(isShortStayGmt(short8001), true);
  assert.equal(isShortStayGmt(weekly7000), false);
  assert.equal(isDailyOnlyGmt(short8001), true);

  const d5 = computeGmtValuation(short8001, 5, 1, { weeklyGmt: weekly7000 });
  assert.equal(d5.isShortStayOutOfRange, false);
  assert.equal(d5.shortStayWarning, null);
  assert.ok(Math.abs(d5.baseAmount - 5 * 283.19) < 1e-6);

  const d7 = computeGmtValuation(short8001, 7, 1, { weeklyGmt: weekly7000 });
  assert.equal(d7.isShortStayOutOfRange, false);
  assert.ok(Math.abs(d7.baseAmount - 7 * 283.19) < 1e-6);

  const d8 = computeGmtValuation(short8001, 8, 1, { weeklyGmt: weekly7000, oncSupplement: true });
  assert.equal(d8.isShortStayOutOfRange, true);
  assert.equal(d8.periodKey, "J7_CAP");
  assert.equal(d8.mainDays, SHORT_STAY_MAX_DAYS);
  assert.equal(d8.isCappedAt90, false);
  assert.equal(d8.weeklyExtraBase, 0);
  assert.equal(d8.oncBase, 7 * 17);
  assert.ok(Math.abs(d8.baseAmount - (7 * 283.19 + 7 * 17)) < 1e-6);
  assert.ok(Math.abs(d8.perUnitAmount - (283.19 + 17)) < 1e-6);
  assert.match(d8.shortStayWarning || "", /sans bascule 7xxx/i);

  const d100 = computeGmtValuation(short8001, 100, 1, { weeklyGmt: weekly7000 });
  assert.equal(d100.isShortStayOutOfRange, true);
  assert.equal(d100.isCappedAt90, false);
  assert.equal(d100.extraDaysAfter90, 0);
  assert.equal(d100.weeklyExtraBase, 0);
  assert.ok(Math.abs(d100.baseAmount - 7 * 283.19) < 1e-6);

  // Comparator marks milestones > 7 j as non-applicable for 8xxx
  const cmp = buildCompareSummary(
    [short8001, { ...HC_21_ROW, weeklyGmt: WEEKLY_7002 }],
    `${HC_21_ROW.gmt}-${HC_21_ROW.gme}`,
    30,
    1,
  );
  const sEntry = cmp.items.find((i) => i.row.gmt === "8001")!;
  assert.equal(sEntry.typeLabel, "Court < 8 j (plafond 7 j)");
  assert.equal(sEntry.milestones.find((m) => m.day === 7)?.applicable, true);
  assert.equal(sEntry.milestones.find((m) => m.day === 14)?.applicable, false);
  assert.equal(sEntry.milestones.find((m) => m.day === 14)?.zone, "N/A (> 7 j)");
  assert.equal(sEntry.milestones.find((m) => m.day === 90)?.applicable, false);
});

test("GN 2303 palliative variants distinguish Base / LISP (+30%) / USP (+50%)", () => {
  const baseRow: GmtRow = { ...PALLIATIF_2303, gmt: "1267" };
  const lispRow: GmtRow = { ...PALLIATIF_2303, gmt: "1268", szb: 320.95, tzb: 28885.86, tzf1: 28885.86, szh: 320.95 };
  const uspRow: GmtRow = { ...PALLIATIF_2303, gmt: "1269", szb: 370.33, tzb: 33329.84, tzf1: 33329.84, szh: 370.33 };
  const htp2303: GmtRow = { ...HTP_ROW, gmt: "1266", gme: "2303LA0", label: "Soins palliatifs / HTP" };
  const weekly2303: GmtRow = { ...WEEKLY_7002, gmt: "7212", gme: "2303TA1", label: "Soins palliatifs / HC Réadaptation globale / GMT2" };

  assert.equal(getPalliativeVariant(baseRow)?.code, "base");
  assert.equal(getPalliativeVariant(lispRow)?.code, "lisp");
  assert.equal(getPalliativeVariant(uspRow)?.code, "usp");
  assert.equal(getPalliativeVariant(htp2303), null);
  assert.equal(getPalliativeVariant(weekly2303), null);
  assert.equal(getPalliativeVariant(HC_21_ROW), null);

  assert.equal(getGmtTypeLabel(baseRow), "Palliatifs · Base");
  assert.equal(getGmtTypeLabel(lispRow), "Palliatifs · LISP (+30 %)");
  assert.equal(getGmtTypeLabel(uspRow), "Palliatifs · USP (+50 %)");
  assert.equal(getGmtTypeLabel(weekly2303), "Hebdo (> J90) · tarif unique");
  assert.match(getDailyOnlyReason(lispRow) || "", /LISP/i);
  assert.match(getDailyOnlyReason(weekly2303) || "", /tarif unique/i);
});

test("buildSimLineFromAct carries over compatible catalog filters and selects right frequency", () => {
  const actMixS = {
    code: "07S08",
    type: "S",
    coll: "2",
    intervenants: ["22", "70"],
    ponderations: [
      { coll: "0", intervenant: "22", points: 10, modTps: false, modL1: false, modL2: false, modL3: false },
      { coll: "1", intervenant: "70", points: 4, modTps: false, modL1: false, modL2: false, modL3: false },
    ],
  };

  // Defaults without filters
  assert.deepEqual(buildSimLineFromAct(actMixS, { id: "id-1" }), {
    id: "id-1",
    code: "07S08",
    intervenant: "22",
    coll: "0",
    timeMod: "",
    lieuMod: "",
    qty: 1,
    freq: "week",
  });

  // Carry over compatible intervenant and collFilter = "1"
  assert.deepEqual(
    buildSimLineFromAct(actMixS, { id: "id-2", intervenant: "70", collFilter: "1" }),
    {
      id: "id-2",
      code: "07S08",
      intervenant: "70",
      coll: "1",
      timeMod: "",
      lieuMod: "",
      qty: 1,
      freq: "week",
    },
  );

  // Fall back when requested intervenant or collFilter is incompatible with the act
  const actIndE = {
    code: "01E01",
    type: "E",
    coll: "0",
    intervenants: ["24"],
    ponderations: [
      { coll: "0", intervenant: "24", points: 15, modTps: false, modL1: false, modL2: false, modL3: false },
    ],
  };
  assert.deepEqual(
    buildSimLineFromAct(actIndE, { id: "id-3", intervenant: "99", collFilter: "1" }),
    {
      id: "id-3",
      code: "01E01",
      intervenant: "24",
      coll: "0",
      timeMod: "",
      lieuMod: "",
      qty: 1,
      freq: "total",
    },
  );

  // Collective-only M act uses coll="1" and freq="total"
  const actCollM = {
    code: "10M01",
    type: "M",
    coll: "1",
    intervenants: [],
    ponderations: [
      { coll: "1", intervenant: "27", points: 8, modTps: false, modL1: false, modL2: false, modL3: false },
    ],
  };
  assert.deepEqual(buildSimLineFromAct(actCollM, { id: "id-4", collFilter: "0" }), {
    id: "id-4",
    code: "10M01",
    intervenant: "27",
    coll: "1",
    timeMod: "",
    lieuMod: "",
    qty: 1,
    freq: "total",
  });

  // Intervenant present only in ponderations (not in intervenants list) is still accepted
  assert.equal(buildSimLineFromAct(actCollM, { id: "id-5", intervenant: "27" }).intervenant, "27");
});

test("HTP GR bands and classifier follow official ATIH boundaries (K < bas <= J < haut <= I, else L)", () => {
  const tiered0109 = {
    htpTresIntense: true,
    htpIntense: true,
    htpModeree: true,
    htpIndiff: false,
    htpPed: true,
    htpSeuilBas: 60,
    htpSeuilHaut: 150,
  };
  assert.deepEqual(
    getHtpGrBands(tiered0109).map((b) => ({ code: b.code, label: b.label, rangeText: b.rangeText })),
    [
      { code: "K", label: "Modérée", rangeText: "< 60 pts/j" },
      { code: "J", label: "Intense", rangeText: "≥ 60 et < 150 pts/j" },
      { code: "I", label: "Très intense", rangeText: "≥ 150 pts/j" },
    ],
  );
  assert.equal(classifyHtpGr(tiered0109, 59.9).code, "K");
  assert.equal(classifyHtpGr(tiered0109, 60).code, "J");
  assert.equal(classifyHtpGr(tiered0109, 149.9).code, "J");
  assert.equal(classifyHtpGr(tiered0109, 150).code, "I");

  const indiff0106 = {
    htpTresIntense: false,
    htpIntense: false,
    htpModeree: false,
    htpIndiff: true,
    htpPed: false,
    htpSeuilBas: null,
    htpSeuilHaut: null,
  };
  assert.equal(getHtpGrBands(indiff0106).length, 1);
  assert.equal(getHtpGrBands(indiff0106)[0].code, "L");
  assert.equal(classifyHtpGr(indiff0106, 200).code, "L");
});

test("HC Monday-Friday denominator handles default 5/7, exact entry weekdays, and weekend-only fallback", () => {
  // Default 5/7 estimate (exact for multiples of 7)
  assert.deepEqual(computeHcWeekdayDenominator(1), { days: 1, isExact: false, usedWeekendFallback: false });
  assert.deepEqual(computeHcWeekdayDenominator(7), { days: 5, isExact: false, usedWeekendFallback: false });
  assert.deepEqual(computeHcWeekdayDenominator(10), { days: 7, isExact: false, usedWeekendFallback: false });
  assert.deepEqual(computeHcWeekdayDenominator(21), { days: 15, isExact: false, usedWeekendFallback: false });
  assert.deepEqual(computeHcWeekdayDenominator(28), { days: 20, isExact: false, usedWeekendFallback: false });
  assert.deepEqual(computeHcWeekdayDenominator(60), { days: 43, isExact: false, usedWeekendFallback: false });

  // Exact count by entry weekday
  assert.deepEqual(computeHcWeekdayDenominator(10, 1), { days: 8, isExact: true, usedWeekendFallback: false }); // Mon entry
  assert.deepEqual(computeHcWeekdayDenominator(10, 6), { days: 6, isExact: true, usedWeekendFallback: false }); // Sat entry
  assert.deepEqual(computeHcWeekdayDenominator(10, 3), { days: 8, isExact: true, usedWeekendFallback: false }); // Wed entry

  // Multiples of 7 are invariant across all entry weekdays
  for (let dow = 0; dow <= 6; dow++) {
    assert.equal(computeHcWeekdayDenominator(21, dow as 0 | 1 | 2 | 3 | 4 | 5 | 6).days, 15);
  }

  // Weekend-only stay falls back to weekend presence days (ATIH rule)
  assert.deepEqual(computeHcWeekdayDenominator(1, 6), { days: 1, isExact: true, usedWeekendFallback: true });
  assert.deepEqual(computeHcWeekdayDenominator(2, 6), { days: 2, isExact: true, usedWeekendFallback: true });
  assert.deepEqual(computeHcWeekdayDenominator(1, 0), { days: 1, isExact: true, usedWeekendFallback: true });

  // ISO date parsing without timezone drift
  assert.equal(parseIsoDateWeekday("2026-01-05"), 1); // Monday
  assert.equal(parseIsoDateWeekday("2026-01-10"), 6); // Saturday
  assert.equal(parseIsoDateWeekday("2026-02-30"), null); // Invalid date
  assert.equal(parseIsoDateWeekday("not-a-date"), null);
});
