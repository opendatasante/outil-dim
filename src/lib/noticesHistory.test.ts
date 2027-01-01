import assert from "node:assert/strict";
import test from "node:test";
import {
  filterNoticeDiffs,
  searchNoticesPages,
  type NoticeDiffItem,
  type NoticeSearchDoc,
} from "./noticesHistory";

const sampleDiffs: NoticeDiffItem[] = [
  {
    champ: "mco",
    status: "added",
    title: "2.1. Entrée en droit commun d'actes du RIHN",
    pageOld: null,
    pageNew: 6,
    summary: "Nouvelle rubrique 2027",
    excerptOld: null,
    excerptNew: "Biologie innovante transférée en droit commun",
    changes: [{ kind: "added", text: "Entrée en droit commun RIHN" }],
  },
  {
    champ: "smr",
    status: "modified",
    title: "3.1. Évolutions CSAR et pondérations",
    pageOld: 18,
    pageNew: 17,
    summary: "Section actualisée",
    excerptOld: "CSARR transitoire",
    excerptNew: "CSAR obligatoire",
    changes: [
      { kind: "removed", text: "CSARR transitoire" },
      { kind: "added", text: "CSAR obligatoire" },
    ],
  },
  {
    champ: "had",
    status: "removed",
    title: "4.2. Ancien recueil expérimental",
    pageOld: 14,
    pageNew: null,
    summary: "Rubrique retirée",
    excerptOld: "Dispositif expérimental terminé",
    excerptNew: null,
    changes: [{ kind: "removed", text: "Dispositif expérimental terminé" }],
  },
];

test("filterNoticeDiffs filters by champ, status and accent-insensitive query", () => {
  assert.equal(filterNoticeDiffs(sampleDiffs, { champ: "mco" }).length, 1);
  assert.equal(filterNoticeDiffs(sampleDiffs, { status: "removed" }).length, 1);
  assert.equal(
    filterNoticeDiffs(sampleDiffs, { query: "ponderations" }).length,
    1,
  );
  assert.equal(
    filterNoticeDiffs(sampleDiffs, { query: "entree en droit commun" })[0].champ,
    "mco",
  );
  assert.equal(
    filterNoticeDiffs(sampleDiffs, { champ: "smr", status: "added" }).length,
    0,
  );
});

test("searchNoticesPages finds matches across documents, respects docId filter and sorts newest first", () => {
  const index: NoticeSearchDoc[] = [
    {
      docId: "pmsi-2025-v2",
      reference: "ATIH-506-6-2024",
      year: "2025",
      docType: "annuelle",
      title: "Notice 2025",
      pages: [
        { page: 10, text: "Ajout du dispositif SONOCLOUD-9 en forfait innovation." },
        { page: 18, text: "Déploiement du CSAR et fin progressive du CSARR." },
      ],
    },
    {
      docId: "pmsi-2027",
      reference: "ATIH-274-8-2026",
      year: "2027",
      docType: "annuelle",
      title: "Notice 2027",
      pages: [
        { page: 20, text: "Évolutions du CSAR en SMR. Le CSAR intègre de nouveaux actes." },
      ],
    },
  ];

  const allCsar = searchNoticesPages(index, "csar");
  assert.equal(allCsar.total, 2);
  assert.equal(allCsar.hits[0].docId, "pmsi-2027");
  assert.equal(allCsar.hits[0].matchCount, 2);

  const only2025 = searchNoticesPages(index, "sonocloud", { docId: "pmsi-2025-v2" });
  assert.equal(only2025.total, 1);
  assert.equal(only2025.hits[0].page, 10);

  const tooShort = searchNoticesPages(index, "a");
  assert.equal(tooShort.total, 0);
});
