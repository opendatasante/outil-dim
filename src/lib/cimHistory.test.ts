import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  collectTransitionChapters,
  countTotalChanges,
  filterHistoryTransition,
  formatUsageLabel,
} from "./cimHistory";
import type { CimHistoryData } from "./types";

const ROOT = process.cwd();
const HISTORY_PATH = path.join(ROOT, "data", "generated", "cim10_history.json");
const LATEST_MANIFEST_PATH = path.join(ROOT, "data", "input", "CIM-10", "latest", "manifest.json");
const STATS_PATH = path.join(ROOT, "data", "generated", "stats.json");

test("latest manifest and companion files exist and match stats.json", () => {
  const manifest = JSON.parse(fs.readFileSync(LATEST_MANIFEST_PATH, "utf8"));
  assert.equal(manifest.claml.year, "2025");
  assert.equal(manifest.pmsiVolume1Pdf.year, "2026");
  assert.equal(manifest.libcim10multi.year, "2027");

  for (const rel of [
    manifest.claml.file,
    manifest.claml.json,
    manifest.libcim10multi.file,
    manifest.libcim10multi.json,
    manifest.pmsiVolume1Pdf.txt,
    manifest.pmsiVolume1Pdf.json,
  ]) {
    const full = path.join(ROOT, "data", "input", "CIM-10", "latest", rel);
    assert.ok(fs.existsSync(full), `Missing latest companion file: ${full}`);
  }

  const stats = JSON.parse(fs.readFileSync(STATS_PATH, "utf8"));
  assert.equal(stats.versions.clamlYear, "2025");
  assert.equal(stats.versions.libcimYear, "2027");
  assert.equal(stats.totalCodes, 42902);
});

test("cim10_history.json captures exact 2026->2027 CMD 29 codes, 2025->2026 stability, and 2019->2025 diff", () => {
  const data = JSON.parse(fs.readFileSync(HISTORY_PATH, "utf8")) as CimHistoryData;
  assert.equal(data.versions.length, 4);
  assert.equal(data.transitions.length, 3);

  const t2627 = data.transitions.find((t) => t.id === "2026-2027");
  assert.ok(t2627);
  assert.deepEqual(
    t2627.added.map((a) => a.norm),
    ["Z493", "Z494", "Z495", "Z5102"],
  );
  assert.equal(t2627.summary.removed, 0);
  assert.equal(t2627.summary.labelChanged, 0);

  const t2526 = data.transitions.find((t) => t.id === "2025-2026");
  assert.ok(t2526);
  assert.equal(countTotalChanges(t2526.summary), 0);

  const t1925 = data.transitions.find((t) => t.id === "2019-2025");
  assert.ok(t1925);
  assert.equal(t1925.summary.added, 49);
  assert.equal(t1925.summary.removed, 0);
  assert.equal(t1925.summary.labelChanged, 25);
  assert.equal(t1925.summary.usageChanged, 3);
  assert.equal(t1925.summary.rubricChanged, 55);
});

test("filterHistoryTransition filters by query, chapter, and change type accurately", () => {
  const data = JSON.parse(fs.readFileSync(HISTORY_PATH, "utf8")) as CimHistoryData;
  const t2627 = data.transitions.find((t) => t.id === "2026-2027")!;
  const t1925 = data.transitions.find((t) => t.id === "2019-2025")!;

  const radioOnly = filterHistoryTransition(t2627, {
    query: "radiotherapie",
    changeType: "all",
    chapter: "",
  });
  assert.deepEqual(
    radioOnly.added.map((r) => r.norm),
    ["Z5102"],
  );

  const byDotCode = filterHistoryTransition(t2627, {
    query: "Z49.4",
    changeType: "added",
    chapter: "XXI",
  });
  assert.deepEqual(
    byDotCode.added.map((r) => r.norm),
    ["Z494"],
  );

  const usageOnly = filterHistoryTransition(t1925, {
    query: "",
    changeType: "usage",
    chapter: "",
  });
  assert.equal(usageOnly.usageChanged.length, 3);
  assert.equal(usageOnly.added.length, 0);

  const chs = collectTransitionChapters(t1925);
  assert.ok(chs.includes("I") && chs.includes("XXI") && chs.includes("XXII"));
  assert.equal(formatUsageLabel("dagger"), "† dague");
  assert.equal(formatUsageLabel("aster"), "* astérisque");
  assert.equal(formatUsageLabel(""), "aucun");
});
