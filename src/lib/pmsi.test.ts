import test from "node:test";
import assert from "node:assert/strict";
import { normCode, normSearch } from "./normalize";
import {
  computeGmtValuation,
  defaultSegurIndexForSector,
  isSingleDayForfait,
  type GmtRow,
} from "./smrCalc";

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

  const v1 = computeGmtValuation(HTP_ROW, 1, 1);
  assert.equal(v1.isSingleDayHtp, true);
  assert.equal(v1.unitLabel, "/ venue");
  assert.equal(v1.adjustedAmount, 219.58);
  assert.equal(v1.perUnitAmount, 219.58);

  const v5 = computeGmtValuation(HTP_ROW, 5, 1.0141);
  assert.equal(v5.unitLabel, "/ venue");
  assert.ok(Math.abs(v5.perUnitAmount - 219.58 * 1.0141) < 1e-6);
  assert.ok(Math.abs(v5.adjustedAmount - 5 * 219.58 * 1.0141) < 1e-6);
});

test("HC 21-day forfait handles ZB, TZF1/2/3, and ZH accurately", () => {
  const zb = computeGmtValuation(HC_21_ROW, 6, 1);
  assert.equal(zb.periodKey, "ZB");
  assert.equal(zb.baseAmount, 900); // 1000 - (8 - 6) * 50

  const t1 = computeGmtValuation(HC_21_ROW, 10, 1);
  assert.equal(t1.periodKey, "TZF1");
  assert.equal(t1.baseAmount, 2000);

  const t2 = computeGmtValuation(HC_21_ROW, 16, 1);
  assert.equal(t2.periodKey, "TZF2");
  assert.equal(t2.baseAmount, 2400);

  const t3 = computeGmtValuation(HC_21_ROW, 25, 1);
  assert.equal(t3.periodKey, "TZF3");
  assert.equal(t3.baseAmount, 2800);

  const zh = computeGmtValuation(HC_21_ROW, 30, 1);
  assert.equal(zh.periodKey, "ZH");
  assert.equal(zh.baseAmount, 3040); // 2800 + (30 - 28) * 120
});

test("defaultSegurIndexForSector picks matching DAF or OQN coefficient", () => {
  const coefs = [
    { label: "Etablissements mentionnés au a de l article L.162-22", value: 0.0141 },
    { label: "Etablissements mentionnés au b et c de l article L.162-22", value: -0.0208 },
    { label: "Etablissements privés à but non lucratif", value: -0.0111 },
    { label: "Etablissements privés à but lucratif", value: 0.0012 },
  ];
  assert.equal(defaultSegurIndexForSector("daf", coefs), 0);
  assert.equal(defaultSegurIndexForSector("oqn", coefs), 3);
  assert.equal(defaultSegurIndexForSector("oqn", []), -1);
});
