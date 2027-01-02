import assert from "node:assert/strict";
import { test } from "node:test";
import {
  filterGhmCma,
  filterGhmListEntries,
  filterGhmRacines,
  searchGhmPages,
  type GhmCmaEntry,
  type GhmDocumentMeta,
  type GhmListEntry,
  type GhmRacine,
} from "./ghmHistory";

const sampleRacines: GhmRacine[] = [
  { cmd: "01", code: "01C03", type: "C", label: "Craniotomies pour traumatisme", vol2Page: 10 },
  { cmd: "01", code: "01M30", type: "M", label: "Accidents vasculaires cérébraux", vol2Page: 25 },
  { cmd: "05", code: "05K06", type: "K", label: "Actes vasculaires interventionnels", vol2Page: 185 },
];

test("filterGhmRacines filters by CMD, type, and accent-insensitive query", () => {
  assert.equal(filterGhmRacines(sampleRacines, { cmd: "01" }).length, 2);
  assert.equal(filterGhmRacines(sampleRacines, { type: "K" })[0]?.code, "05K06");
  assert.equal(filterGhmRacines(sampleRacines, { query: "cerebraux" })[0]?.code, "01M30");
  assert.equal(filterGhmRacines(sampleRacines, { cmd: "05", type: "M" }).length, 0);
});

test("filterGhmListEntries matches list code, code, and folded label with total count", () => {
  const entries: GhmListEntry[] = [
    { cmd: "01", list: "D-0101", listLabel: "Migraines et céphalées", code: "G43.0", label: "Migraine sans aura" },
    { cmd: "01", list: "A-002", listLabel: "Craniotomies", code: "AAFA001-00/0", label: "Exérèse de tumeur" },
  ];
  const res = filterGhmListEntries(entries, { query: "cephalees", limit: 1 });
  assert.equal(res.total, 1);
  assert.equal(res.items[0]?.code, "G43.0");
  assert.equal(filterGhmListEntries(entries, { query: "aafa001" }).total, 1);
});

test("filterGhmCma supports dotted code search and severity level filtering", () => {
  const cmas: GhmCmaEntry[] = [
    { code: "A000", level: 2, label: "Choléra" },
    { code: "I509", level: 3, label: "Insuffisance cardiaque" },
    { code: "J960", level: 4, label: "Insuffisance respiratoire aiguë" },
  ];
  assert.equal(filterGhmCma(cmas, { query: "I50.9" }).items[0]?.code, "I509");
  assert.equal(filterGhmCma(cmas, { level: 4 }).total, 1);
  assert.equal(filterGhmCma(cmas, { level: 3, query: "aigue" }).total, 0);
});

test("searchGhmPages matches accent-insensitively and honors volume filter", () => {
  const meta1: GhmDocumentMeta = {
    id: "ghm-2026-vol1",
    year: "2026",
    volume: 1,
    title: "Vol 1",
    shortTitle: "Vol. 1",
    statusLabel: "2026",
    originalName: "Volume_1.pdf",
    sourceFile: "data/input/GHM/2026/ghm_2026_vol1_presentation_annexes.pdf",
    jsonFile: "a.json",
    txtFile: "a.txt",
    latestStem: "ghm_vol1",
    pageCount: 2,
    wordCount: 10,
    sizeBytes: 100,
    sha256: "abc",
    sectionCount: 0,
    sections: [],
  };
  const meta2: GhmDocumentMeta = { ...meta1, id: "ghm-2026-vol2", volume: 2, shortTitle: "Vol. 2" };
  const hits = searchGhmPages(
    [
      { doc: meta1, pages: [{ page: 1, text: "Principe de sévérité CMA niveau 4" }] },
      { doc: meta2, pages: [{ page: 12, text: "Séance de chimiothérapie et sévérité" }] },
    ],
    "severite",
    { vol: 2 },
  );
  assert.equal(hits.length, 1);
  assert.equal(hits[0]?.docId, "ghm-2026-vol2");
  assert.equal(hits[0]?.page, 12);
});
