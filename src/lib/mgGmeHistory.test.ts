import assert from "node:assert/strict";
import test from "node:test";
import { filterMgSections, searchMgPages, type MgGmeSection } from "./mgGmeHistory";

const SAMPLE_SECTIONS: MgGmeSection[] = [
  { page: 6, kind: "cm", code: "CM 01", title: "CM 01 — Affections du système nerveux" },
  { page: 7, kind: "gn", code: "GN 0103", cm: "CM 01", title: "GN 0103 — Etats végétatifs chroniques" },
  { page: 100, kind: "cm", code: "CM 08", title: "CM 08 — Affections ostéoarticulaires" },
  { page: 102, kind: "gn", code: "GN 0803", cm: "CM 08", title: "GN 0803 — Amputations" },
];

test("filterMgSections filters by CM, kind, and accent-insensitive query", () => {
  assert.equal(filterMgSections(SAMPLE_SECTIONS, { kind: "gn" }).length, 2);
  assert.equal(filterMgSections(SAMPLE_SECTIONS, { cm: "CM 01" }).length, 2);
  const res = filterMgSections(SAMPLE_SECTIONS, { query: "vegetatifs" });
  assert.equal(res.length, 1);
  assert.equal(res[0].code, "GN 0103");
});

test("searchMgPages finds accent-insensitive matches, respects filters, and ranks by year & occurrences", () => {
  const docs = [
    {
      id: "mg-gme-2025-vol1",
      year: "2025",
      volume: 1,
      shortTitle: "Vol. 1",
      pages: [{ page: 10, text: "Principe de réadaptation en SMR. Réadaptation intensive." }],
    },
    {
      id: "mg-gme-2026-vol1",
      year: "2026",
      volume: 1,
      shortTitle: "Vol. 1",
      pages: [
        { page: 12, text: "La réadaptation spécialisée." },
        { page: 14, text: "Algorithme CSAR et transition CSAR vers CSAR." },
      ],
    },
  ];

  assert.deepEqual(searchMgPages(docs, "a"), []);

  const hits = searchMgPages(docs, "readaptation");
  assert.equal(hits.length, 2);
  assert.equal(hits[0].year, "2026");

  const csarHits = searchMgPages(docs, "csar", { year: "2026", volume: 1 });
  assert.equal(csarHits.length, 1);
  assert.equal(csarHits[0].occurrences, 3);
  assert.equal(csarHits[0].page, 14);
});
