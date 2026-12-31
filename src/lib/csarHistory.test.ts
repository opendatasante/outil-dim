import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  collectCsarTransitionChapters,
  countCsarTotalChanges,
  filterCsarTransition,
} from "./csarHistory";
import type { CsarHistoryData } from "./pmsiExtras";

const ROOT = process.cwd();
const CSAR_DIR = path.join(ROOT, "data", "input", "CSARR-CSAR");
const LATEST_DIR = path.join(CSAR_DIR, "latest");
const HISTORY_PATH = path.join(ROOT, "data", "generated", "csar_history.json");

test("CSARR-CSAR latest manifest and companion files exist", () => {
  const manifestPath = path.join(LATEST_DIR, "manifest.json");
  assert.ok(fs.existsSync(manifestPath), "latest/manifest.json missing");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
    activeVersions: { csar: string; csarr: string; fichesMetiersCount: number };
    files: { latestFile: string; sourceArchive: string }[];
  };
  assert.equal(manifest.activeVersions.csar, "2027");
  assert.equal(manifest.activeVersions.csarr, "2027");
  assert.equal(manifest.activeVersions.fichesMetiersCount, 25);
  assert.ok(manifest.files.length >= 10);
  for (const entry of manifest.files) {
    assert.ok(fs.existsSync(path.join(ROOT, entry.latestFile)), `Missing ${entry.latestFile}`);
    assert.ok(fs.existsSync(path.join(ROOT, entry.sourceArchive)), `Missing ${entry.sourceArchive}`);
  }
});

test("CSARR-CSAR guide TXT companions contain substantial extracted text", () => {
  const txtFiles = [
    "2025/csar_2025_v1_guide.txt",
    "2025/csar_2025_v2_guide.txt",
    "2026/csar_2026_guide_v1.txt",
    "2026/csarr_2026_version_provisoire.txt",
    "2027/csar_2027_guide_provisoire_v1.txt",
    "2027/csar_2027_memo_complet_tous_metiers.txt",
  ];
  for (const rel of txtFiles) {
    const p = path.join(CSAR_DIR, rel);
    assert.ok(fs.existsSync(p), `Missing companion ${rel}`);
    assert.ok(fs.statSync(p).size > 20_000, `Companion too small: ${rel}`);
  }
});

test("csar_history.json reflects accurate, noise-free diffs across versions", () => {
  const history = JSON.parse(fs.readFileSync(HISTORY_PATH, "utf8")) as CsarHistoryData;
  assert.equal(history.transitions.length, 4);

  const byId = Object.fromEntries(history.transitions.map((t) => [t.id, t]));

  const t27 = byId["csar-2025v2-2027"];
  assert.ok(t27);
  assert.equal(t27.summary.added, 0);
  assert.equal(t27.summary.removed, 0);
  assert.equal(t27.summary.labelChanged, 2);
  assert.equal(t27.summary.intervenantChanged, 14);
  assert.equal(t27.summary.modChanged, 0);
  assert.equal(t27.summary.validityOrExclusion, 10);

  const t25 = byId["csar-2025v1-2025v2"];
  assert.ok(t25);
  assert.equal(t25.summary.labelChanged, 5);
  assert.equal(t25.summary.modChanged, 21);
  assert.equal(t25.summary.relatedChanged, 2);
  assert.equal(t25.summary.transcodageModAdded, 6);

  const tc27 = byId["csarr-2026-2027"];
  assert.ok(tc27);
  assert.equal(tc27.summary.validityOrExclusion, 511);

  const tc26 = byId["csarr-2025-2026"];
  assert.ok(tc26);
  assert.equal(countCsarTotalChanges(tc26.summary), 0);
});

test("csarHistory filtering and chapter collection helpers work as expected", () => {
  const history = JSON.parse(fs.readFileSync(HISTORY_PATH, "utf8")) as CsarHistoryData;
  const t27 = history.transitions.find((t) => t.id === "csar-2025v2-2027")!;
  const chapters = collectCsarTransitionChapters(t27);
  assert.ok(chapters.includes("05"));
  assert.ok(chapters.includes("11"));

  const onlyNeuro = filterCsarTransition(t27, {
    query: "neuropsychologue",
    changeType: "intervenant",
  });
  assert.ok(onlyNeuro.intervenantChanged.some((r) => r.code === "05E02"));
  assert.equal(onlyNeuro.labelChanged.length, 0);

  const ch07 = filterCsarTransition(t27, {
    chapter: "07",
    changeType: "validity",
  });
  assert.equal(ch07.validityOrExclusion.length, 7);
});
