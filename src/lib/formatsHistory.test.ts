import assert from "node:assert/strict";
import test from "node:test";
import {
  filterFormatSheetDiffs,
  searchFormatFields,
  type FormatDocumentCompanion,
  type FormatSheetDiff,
} from "./formatsHistory";

const SAMPLE_SHEETS: FormatSheetDiff[] = [
  {
    key: "rss non groupe format",
    nameBefore: "RSS non groupé format 023",
    nameAfter: "RSS non groupé format 024",
    formatBefore: "023",
    formatAfter: "024",
    lengthBefore: "",
    lengthAfter: "",
    status: "modified",
    isTextSheet: false,
    fieldsAdded: 1,
    fieldsModified: 1,
    fieldsRemoved: 0,
    fieldDiffs: [
      {
        status: "modified",
        posOnly: false,
        label: "Nombre de zone d'actes (nZA)",
        changes: [{ attr: "size", label: "Taille", before: "3", after: "4" }],
      },
      {
        status: "added",
        posOnly: false,
        label: "Radiothérapie adaptative",
        changes: [],
      },
    ],
  },
  {
    key: "ficum",
    nameBefore: "FICUM",
    nameAfter: "FICUM",
    formatBefore: "",
    formatAfter: "",
    lengthBefore: "",
    lengthAfter: "",
    status: "unchanged",
    isTextSheet: false,
    fieldsAdded: 0,
    fieldsModified: 0,
    fieldsRemoved: 0,
    fieldDiffs: [],
  },
  {
    key: "pos shift only",
    nameBefore: "Test decalage",
    nameAfter: "Test decalage",
    formatBefore: "",
    formatAfter: "",
    lengthBefore: "",
    lengthAfter: "",
    status: "modified",
    isTextSheet: false,
    fieldsAdded: 0,
    fieldsModified: 1,
    fieldsRemoved: 0,
    fieldDiffs: [
      {
        status: "modified",
        posOnly: true,
        label: "Diagnostic relié (DR)",
        changes: [
          { attr: "start", label: "Début", before: "134", after: "135" },
          { attr: "end", label: "Fin", before: "141", after: "142" },
        ],
      },
    ],
  },
];

const SAMPLE_DOCS: FormatDocumentCompanion[] = [
  {
    id: "mco-standard-2027",
    year: "2027",
    family: "standard",
    champ: "mco",
    title: "Formats MCO 2027",
    sourceFile: "data/input/Formats/2027/standard/formats_mco_2027.xlsx",
    sheetCount: 1,
    fieldCount: 2,
    sheets: [
      {
        name: "RSS non groupé format 024",
        key: "rss non groupe format",
        formatCode: "024",
        recordLength: "",
        applicability: "",
        fieldCount: 2,
        isIntro: false,
        sector: "MCO",
        delimited: false,
        meta: [],
        rawLines: [],
        fields: [
          {
            label: "Radiothérapie adaptative",
            size: "1",
            start: "183",
            end: "183",
            dataType: "A*",
            precision: "Liste",
            mandatory: "F",
            alignment: "Gauche/Espace",
            modalities: "0 : non / 1 : oui",
            notes: "",
          },
          {
            label: "Handibloc",
            size: "1",
            start: "166",
            end: "166",
            dataType: "A*",
            precision: "Liste",
            mandatory: "F",
            alignment: "Gauche/Espace",
            modalities: "1 : oui, hors dispositif Handibloc",
            notes: "",
          },
        ],
      },
    ],
  },
  {
    id: "smr-anonymes-2026",
    year: "2026",
    family: "anonymes",
    champ: "smr",
    title: "Formats anonymes SMR 2026",
    sourceFile: "data/input/Formats/2026/anonymes/formats_anonymes_smr_2026.xlsx",
    sheetCount: 1,
    fieldCount: 1,
    sheets: [
      {
        name: "RHA",
        key: "rha",
        formatCode: "",
        recordLength: "",
        applicability: "",
        fieldCount: 1,
        isIntro: false,
        sector: "SMR",
        delimited: false,
        meta: [],
        rawLines: [],
        fields: [
          {
            label: "Score dépendance habillage",
            size: "1",
            start: "40",
            end: "40",
            dataType: "N",
            precision: "Entier",
            mandatory: "O",
            alignment: "",
            modalities: "1 à 4",
            notes: "",
          },
        ],
      },
    ],
  },
];

test("filterFormatSheetDiffs hides unchanged by default and supports hidePosOnly & accent-insensitive query", () => {
  const changed = filterFormatSheetDiffs(SAMPLE_SHEETS, { status: "changed" });
  assert.equal(changed.length, 2);

  const substantive = filterFormatSheetDiffs(SAMPLE_SHEETS, {
    status: "changed",
    hidePosOnly: true,
  });
  assert.equal(substantive.length, 1);
  assert.equal(substantive[0].formatAfter, "024");

  const matched = filterFormatSheetDiffs(SAMPLE_SHEETS, {
    status: "all",
    query: "radiotherapie",
  });
  assert.equal(matched.length, 1);
  assert.equal(matched[0].nameAfter, "RSS non groupé format 024");
});

test("searchFormatFields matches accents, respects champ/family filters, and rejects short queries", () => {
  assert.deepEqual(searchFormatFields(SAMPLE_DOCS, "a"), []);

  const radioHits = searchFormatFields(SAMPLE_DOCS, "radiotherapie");
  assert.equal(radioHits.length, 1);
  assert.equal(radioHits[0].start, "183");
  assert.equal(radioHits[0].champ, "mco");

  const avqHits = searchFormatFields(SAMPLE_DOCS, "dependance", { family: "anonymes" });
  assert.equal(avqHits.length, 1);
  assert.equal(avqHits[0].champ, "smr");

  const none = searchFormatFields(SAMPLE_DOCS, "dependance", { family: "standard" });
  assert.equal(none.length, 0);
});
