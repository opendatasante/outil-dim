import assert from "node:assert/strict";
import { test } from "node:test";
import {
  filterGuideDiffs,
  filterGuideSections,
  searchGuidePages,
  type GuideDiffEntry,
  type GuideDocumentMeta,
  type GuideSection,
} from "./guidesMethodo";

const sampleDiffs: GuideDiffEntry[] = [
  {
    status: "added",
    code: "III",
    title: "Codage CSAR obligatoire",
    fromPage: null,
    toPage: 42,
    addedCount: 1,
    removedCount: 0,
    ratio: 0,
    addedSamples: ["Le catalogue CSAR remplace le CSARR."],
    removedSamples: [],
  },
  {
    status: "modified",
    code: "2",
    title: "Qualité et chaînage anonyme",
    fromPage: 20,
    toPage: 21,
    addedCount: 2,
    removedCount: 1,
    ratio: 0.88,
    addedSamples: ["Vérification trimestrielle renforcée."],
    removedSamples: ["Vérification annuelle."],
  },
];

test("filterGuideDiffs filters by status and accent-insensitive query", () => {
  assert.equal(filterGuideDiffs(sampleDiffs, { status: "added" }).length, 1);
  assert.equal(filterGuideDiffs(sampleDiffs, { query: "qualite" })[0]?.code, "2");
  assert.equal(filterGuideDiffs(sampleDiffs, { query: "csarr" })[0]?.code, "III");
  assert.equal(filterGuideDiffs(sampleDiffs, { status: "removed" }).length, 0);
});

test("filterGuideSections matches code and folded title", () => {
  const secs: GuideSection[] = [
    { code: "I", title: "I. Production des informations", level: 1, page: 8, printedPage: 2 },
    { code: "IV", title: "IV. Hiérarchisation des diagnostics", level: 1, page: 56, printedPage: 50 },
  ];
  assert.equal(filterGuideSections(secs, "hierarchisation")[0]?.code, "IV");
  assert.equal(filterGuideSections(secs, "iv").length, 1);
});

test("searchGuidePages honors champ filter and orders by year then occurrences", () => {
  const base: GuideDocumentMeta = {
    id: "smr-2026-jo",
    champ: "SMR",
    year: "2026",
    version: "JO",
    isOfficial: true,
    shortTitle: "SMR 2026 JO",
    title: "SMR 2026",
    originalName: "a.pdf",
    sourceFile: "a.pdf",
    txtFile: "a.txt",
    jsonFile: "a.json",
    latestStem: null,
    pageCount: 2,
    wordCount: 20,
    sizeBytes: 100,
    sha256: "x",
    sectionCount: 0,
    sections: [],
  };
  const mcoDoc: GuideDocumentMeta = { ...base, id: "mco-2027-prov", champ: "MCO", year: "2027", shortTitle: "MCO 2027" };
  const hits = searchGuidePages(
    [
      { doc: base, pages: [{ page: 5, text: "Codage de la dépendance et sévérité" }] },
      { doc: mcoDoc, pages: [{ page: 9, text: "Sévérité CMA et sévérité niveau 4" }] },
    ],
    "severite",
    { champ: "MCO" },
  );
  assert.equal(hits.length, 1);
  assert.equal(hits[0]?.docId, "mco-2027-prov");
  assert.equal(hits[0]?.occurrences, 2);
});
