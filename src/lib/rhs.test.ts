import assert from "node:assert/strict";
import test from "node:test";
import { auditAndAnalyzeRhs, buildIssuesCsv, buildStaysCsv } from "./rhsAnalytics";
import {
  buildDashboardHtmlReport,
  buildDashboardSnapshotJson,
  escapeHtml,
  getExportFileName,
  parseDashboardSnapshotJson,
  RHS_SNAPSHOT_SCHEMA,
  RHS_SNAPSHOT_VERSION,
} from "./rhsExport";
import {
  buildInteractiveDashboardHtmlReport,
  safeJsonForScript,
} from "./rhsInteractiveExport";
import { countPresence, parseRhsContent, serializeSmrFixedLine } from "./rhsParser";
import { generateSampleRhsFile } from "./rhsSample";
import {
  buildAggregatedSharePayload,
  decodeShareHash,
  encodeShareHash,
  isShareHash,
  RHS_SHARE_HASH_PREFIX,
  sharePayloadToSummary,
} from "./rhsShareLink";
import { matchCimSubdivisions } from "./cimSubdivisions";
import { getCimSubdivisions, getOfficialGmeMeta, searchCcam2026 } from "./pmsiExtras";
import {
  formatAvqDeltaLabel,
  formatWeekdayFilterLabel,
  matchesAvqDeltaFilter,
  matchesAvqItemFilter,
  matchesIntensityFilter,
  matchesWeekdayFilter,
} from "./rhsClinicalFilters";
import {
  buildTemporalModel,
  extractTemporalBuckets,
  getGranularityOptions,
  isoWeekToDate,
} from "./rhsTemporal";

test("countPresence counts total and Mon-Fri days accurately", () => {
  assert.deepEqual(countPresence("1111111"), {
    presence: "1111111",
    presenceDays: 7,
    monFriDays: 5,
  });
  assert.deepEqual(countPresence("0101010"), {
    presence: "0101010",
    presenceDays: 3,
    monFriDays: 2,
  });
  assert.deepEqual(countPresence("0000011"), {
    presence: "0000011",
    presenceDays: 2,
    monFriDays: 0,
  });
  assert.equal(countPresence("invalid").presenceDays, 0);
});

test("serializeSmrFixedLine and parseRhsContent round-trip SMR M0D line", () => {
  const line = serializeSmrFixedLine({
    finess: "750100042",
    versionFormat: "M0D",
    numSejour: "SEJ2026A",
    numSemaine: "042026",
    um: "NEU01",
    dateNaissanceIso: "1960-05-10",
    sexe: "1",
    dateEntreeIso: "2026-01-19",
    modeEntree: "6",
    dateSortieIso: "2026-01-25",
    modeSortie: "8",
    typeHospCode: "1",
    presence: "1111111",
    avq: "332211",
    fppc: "Z501",
    mmp: "G811",
    ae: "I633",
    das: ["I10", "E119"],
    csarActs: [{ code: "01A0101", intervenant: "11", points: 24.5, count: 4, lieu: "1" }],
    ccamActs: [{ code: "DEQP003", phase: "0", activite: "1" }],
    gme: "0109SB2",
    gmt: "0138",
    postChir: true,
  });

  const parsed = parseRhsContent(line, "test.txt");
  assert.equal(parsed.format, "SMR_RHS_FIXE");
  assert.equal(parsed.detectedVersion, "M0D");
  assert.equal(parsed.malformedLines, 0);
  const rec = parsed.records[0];
  assert.equal(rec.numSejour, "SEJ2026A");
  assert.equal(rec.typeHosp, "HC");
  assert.equal(rec.avqPhy, 10);
  assert.equal(rec.avqCog, 2);
  assert.equal(rec.mmp, "G811");
  assert.deepEqual(rec.das, ["I10", "E119"]);
  assert.equal(rec.csarActs[0].points, 24.5);
  assert.equal(rec.csarActs[0].count, 4);
  assert.equal(rec.ccamActs[0].code, "DEQP003");
  assert.equal(rec.gme, "0109SB2");
  assert.equal(rec.gmt, "0138");
  assert.equal(rec.postChir, true);
});

test("CSV delimited fallback parses semicolon exports", () => {
  const csv = [
    "num_sejour;semaine;type_hosp;date_entree;date_sortie;mmp;fppc;ae;das;csar;gme;avq_phy;avq_cog",
    "S001;022026;HC;2026-01-05;2026-01-19;G811;Z501;I633;I10,E119;01A0101:25;0109SB1;9;4",
    "S002;022026;HTP;2026-01-06;2026-01-16;I500;Z501;;I10;05A0101:15;0506JA0;4;2",
  ].join("\n");

  const parsed = parseRhsContent(csv, "export.csv");
  assert.equal(parsed.format, "CSV");
  assert.equal(parsed.parsedLines, 2);
  const summary = auditAndAnalyzeRhs(parsed);
  assert.equal(summary.totalStays, 2);
  assert.equal(summary.hcStays, 1);
  assert.equal(summary.htpStays, 1);
  assert.equal(summary.stays[0].das.length > 0, true);
});

test("audit detects GN2303 sev2, HTP non-A0, duplicate week, invalid dates, missing MMP, Z966 no AE", () => {
  const lines = [
    // GN 2303 avec sévérité 2
    serializeSmrFixedLine({
      finess: "750100042", numSejour: "PALL1", numSemaine: "022026",
      dateNaissanceIso: "1945-01-01", sexe: "2", dateEntreeIso: "2026-01-05", dateSortieIso: "2026-01-18",
      typeHospCode: "1", presence: "1111111", avq: "444433", fppc: "Z515", mmp: "Z515",
      gme: "2303SB2", gmt: "2304", csarActs: [{ code: "09A0101", intervenant: "51", points: 10, count: 1 }],
    }),
    // HTP avec GME non A0
    serializeSmrFixedLine({
      finess: "750100042", numSejour: "HTP1", numSemaine: "022026",
      dateNaissanceIso: "1970-01-01", sexe: "1", dateEntreeIso: "2026-01-05", dateSortieIso: "2026-01-16",
      typeHospCode: "2", presence: "0101000", avq: "111111", fppc: "Z501", mmp: "M545",
      gme: "0840SA1", gmt: "0880", csarActs: [{ code: "01A0101", intervenant: "11", points: 15, count: 2 }],
    }),
    // Doublon + Z966 sans AE + aucun CSAR
    serializeSmrFixedLine({
      finess: "750100042", numSejour: "DUP1", numSemaine: "032026",
      dateNaissanceIso: "1950-01-01", sexe: "2", dateEntreeIso: "2026-01-12", dateSortieIso: "2026-01-25",
      typeHospCode: "1", presence: "1111111", avq: "221111", fppc: "Z501", mmp: "Z966",
    }),
    serializeSmrFixedLine({
      finess: "750100042", numSejour: "DUP1", numSemaine: "032026",
      dateNaissanceIso: "1950-01-01", sexe: "2", dateEntreeIso: "2026-01-12", dateSortieIso: "2026-01-25",
      typeHospCode: "1", presence: "1111111", avq: "221111", fppc: "Z501", mmp: "Z966",
    }),
    // Sortie < entrée + MMP vide
    serializeSmrFixedLine({
      finess: "750100042", numSejour: "BAD1", numSemaine: "042026",
      dateNaissanceIso: "1960-01-01", sexe: "1", dateEntreeIso: "2026-02-10", dateSortieIso: "2026-02-01",
      typeHospCode: "1", presence: "1111100", avq: "000000", fppc: "", mmp: "",
    }),
  ];

  const parsed = parseRhsContent(lines.join("\n"), "audit.txt");
  const summary = auditAndAnalyzeRhs(parsed, {
    codeRefs: {
      cim: {
        S69: { code: "S69", displayCode: "S69", short: "Trauma", ssr: "NNN", cm: "08", cma: false, secIntent: false, usage: "" },
        Z515: { code: "Z515", displayCode: "Z51.5", short: "Palliatifs", ssr: "OOO", cm: "23", cma: false, secIntent: false, usage: "" },
        Z966: { code: "Z966", displayCode: "Z96.6", short: "Prothèse", ssr: "ONO", cm: "08", cma: false, secIntent: false, usage: "" },
        Z501: { code: "Z501", displayCode: "Z50.1", short: "Rééduc.", ssr: "OOO", cm: "", cma: false, secIntent: false, usage: "" },
        M545: { code: "M545", displayCode: "M54.5", short: "Lombalgie", ssr: "OOO", cm: "08", cma: false, secIntent: false, usage: "" },
      },
      cmaCcam: {},
    },
  });

  const ruleIds = new Set(summary.issues.map((i) => i.ruleId));
  assert.ok(ruleIds.has("GN2303_SEV2"));
  assert.ok(ruleIds.has("HTP_GME_FORMAT"));
  assert.ok(ruleIds.has("DUPLICATE_WEEK"));
  assert.ok(ruleIds.has("Z966_NO_AE"));
  assert.ok(ruleIds.has("NO_REHAB_ACTS"));
  assert.ok(ruleIds.has("INVALID_DATES"));
  assert.ok(ruleIds.has("MISSING_MMP"));
  assert.ok(ruleIds.has("MISSING_FPPC"));
  assert.ok(ruleIds.has("AVQ_INVALID"));
});

test("audit validates CIM-10 profile mismatch and potential CMA on level 1 stay", () => {
  const line = serializeSmrFixedLine({
    finess: "750100042", numSejour: "PROF1", numSemaine: "022026",
    dateNaissanceIso: "1955-01-01", sexe: "1", dateEntreeIso: "2026-01-05", dateSortieIso: "2026-01-20",
    typeHospCode: "1", presence: "1111111", avq: "221111", fppc: "Z501", mmp: "S69",
    das: ["J189", "BADCODE"], gme: "0837SA1", gmt: "0812",
    csarActs: [{ code: "01A0101", intervenant: "11", points: 20, count: 3 }],
  });

  const parsed = parseRhsContent(line, "prof.txt");
  const summary = auditAndAnalyzeRhs(parsed, {
    codeRefs: {
      cim: {
        Z501: { code: "Z501", displayCode: "Z50.1", short: "Rééduc.", ssr: "OOO", cm: "", cma: false, secIntent: false, usage: "" },
        S69: { code: "S69", displayCode: "S69", short: "Code père", ssr: "NNN", cm: "08", cma: false, secIntent: false, usage: "" },
        J189: { code: "J189", displayCode: "J18.9", short: "Pneumonie", ssr: "OOO", cm: "04", cma: true, secIntent: false, usage: "" },
      },
      cmaCcam: {},
    },
  });

  const ruleIds = new Set(summary.issues.map((i) => i.ruleId));
  assert.ok(ruleIds.has("CIM_PROFILE_MISMATCH"));
  assert.ok(ruleIds.has("CIM_UNKNOWN"));
  assert.ok(ruleIds.has("CMA_POTENTIAL"));
});

test("sample RHS dataset parses cleanly and exports valid CSVs", () => {
  const sample = generateSampleRhsFile();
  const parsed = parseRhsContent(sample.content, sample.fileName);
  assert.equal(parsed.malformedLines, 0);
  assert.ok(parsed.parsedLines > 80);

  const summary = auditAndAnalyzeRhs(parsed);
  assert.ok(summary.totalStays >= 30);
  assert.ok(summary.hcStays > 0);
  assert.ok(summary.htpStays > 0);
  assert.ok(summary.dms.overall.mean > 0);
  assert.ok(summary.quality.criticalCount > 0);
  assert.ok(summary.quality.cleanStays > 0);

  const staysCsv = buildStaysCsv(summary.stays);
  const issuesCsv = buildIssuesCsv(summary.issues);
  assert.ok(staysCsv.startsWith("\uFEFFNumSejour;"));
  assert.ok(issuesCsv.startsWith("\uFEFFGravite;"));
});

test("parseRhsContent parses official ATIH M0D (177+var) and M1D (190+var) formats from formats_smr_2027.xlsx", () => {
  const pad = (s: string, n: number) => s.slice(0, n).padEnd(n, " ");
  const m0dBody =
    pad("750100042", 9) +          // 1..9 FINESS
    pad("M0D", 3) +                // 10..12 version RHS
    pad("1234567", 7) +            // 13..19 num séjour SMR
    pad("ADM00000000000000001", 20) + // 20..39 num adm
    pad("", 13) +                  // 40..52 réservé
    "05012026" +                   // 53..60 date début séjour
    "25012026" +                   // 61..68 date fin séjour
    "15041955" +                   // 69..76 date naissance
    "2" +                          // 77 sexe
    "75013" +                      // 78..82 CP
    "1" +                          // 83 type hosp (HC)
    "05012026" +                   // 84..91 date entrée UM
    "6" +                          // 92 mode entrée
    "1" +                          // 93 provenance
    "25012026" +                   // 94..101 date sortie UM
    "8" +                          // 102 mode sortie
    " " +                          // 103 destination
    "022026" +                     // 104..109 semaine ISO
    "11111" +                      // 110..114 hors WE
    "11" +                         // 115..116 WE
    "NEU1" +                       // 117..120 num UM
    "010" +                        // 121..123 type aut UM
    "01012026" +                   // 124..131 date chir
    pad("", 8) +                   // 132..139 filler
    pad("G811", 8) +               // 140..147 MMP
    pad("I633", 8) +               // 148..155 AE
    "332211" +                     // 156..161 AVQ
    "02" +                         // 162..163 n1 DAS
    "001" +                        // 164..166 n2 CSARR
    "001" +                        // 167..169 n3 CSAR
    "01" +                         // 170..171 n4 CCAM
    "2" +                          // 172 poursuite projet
    " " +                          // 173 filler
    "  " +                         // 174..175 lits dédiés
    "  ";                          // 176..177 type unité spéc.
  assert.equal(m0dBody.length, 177);

  const dasZone = pad("I10", 8) + pad("E119", 8);
  const csarrZone = pad("ALQ+176", 7) + "   " + "  " + "  " + "  " + "24" + " " + "01" + "06012026" + "01" + "01" + "  ";
  assert.equal(csarrZone.length, 35);
  const csarZone = pad("07S06", 5) + "L1" + "T1" + "  " + " " + "22" + "0" + "0" + "05" + "07012026" + "  " + "  ";
  assert.equal(csarZone.length, 30);
  const ccamZone = "08012026" + pad("DEQP003", 7) + "   " + "0" + "1" + " " + "01";
  assert.equal(ccamZone.length, 23);

  const m0dLine = m0dBody + dasZone + csarrZone + csarZone + ccamZone;
  const parsedM0d = parseRhsContent(m0dLine, "real_m0d.rhs");
  assert.equal(parsedM0d.format, "SMR_RHS_FIXE");
  assert.equal(parsedM0d.detectedVersion, "M0D");
  assert.equal(parsedM0d.malformedLines, 0);
  assert.equal(parsedM0d.encodingHint, "ATIH RHS non groupé (177 car. + var.)");
  const r0 = parsedM0d.records[0];
  assert.equal(r0.finess, "750100042");
  assert.equal(r0.numSejour, "1234567");
  assert.equal(r0.dateEntree, "2026-01-05");
  assert.equal(r0.dateSortie, "2026-01-25");
  assert.equal(r0.dateNaissance, "1955-04-15");
  assert.equal(r0.sexe, "2");
  assert.equal(r0.typeHosp, "HC");
  assert.equal(r0.presenceDays, 7);
  assert.equal(r0.monFriDays, 5);
  assert.equal(r0.um, "NEU1");
  assert.equal(r0.mmp, "G811");
  assert.equal(r0.ae, "I633");
  assert.equal(r0.avqPhy, 10);
  assert.equal(r0.avqCog, 2);
  assert.equal(r0.postChir, true);
  assert.deepEqual(r0.das, ["I10", "E119"]);
  assert.equal(r0.csarActs.length, 2);
  assert.equal(r0.csarActs[0].code, "ALQ+176");
  assert.equal(r0.csarActs[1].code, "07S06");
  assert.equal(r0.csarActs[1].count, 5);
  assert.equal(r0.ccamActs[0].code, "DEQP003");

  // Aucune fausse alerte MISSING_FPPC sur un vrai fichier officiel M0D
  const auditM0d = auditAndAnalyzeRhs(parsedM0d);
  assert.equal(auditM0d.issues.some((i) => i.ruleId === "MISSING_FPPC"), false);

  // RHS groupé officiel M1D (190 car. + zone variable)
  const m1dHeader =
    pad("", 10) +                  // 1..10 Filler
    "M1D" +                        // 11..13 version RHS groupé
    pad("750100042", 9) +          // 14..22 FINESS
    "M0D" +                        // 23..25 version RHS
    pad("1234567", 7) +            // 26..32 num séjour SMR
    pad("ADM00000000000000001", 20) + // 33..52 num adm
    "26" +                         // 53..54 version classif
    "0147SB2" +                    // 55..61 GME (7 car.)
    "000" +                        // 62..64 code retour FG
    "0" +                          // 65 indicateur d'erreur
    m0dBody.slice(52);             // 66..190 identique à M0D pos 53..177
  assert.equal(m1dHeader.length, 190);

  const m1dLine = m1dHeader + dasZone + csarrZone + csarZone + ccamZone;
  const parsedM1d = parseRhsContent(m1dLine, "real_m1d.rhs");
  assert.equal(parsedM1d.detectedVersion, "M1D");
  assert.equal(parsedM1d.encodingHint, "ATIH RHS groupé (190 car. + var.)");
  const r1 = parsedM1d.records[0];
  assert.equal(r1.gme, "0147SB2");
  assert.equal(r1.codeErreurFg, "000");
  assert.equal(r1.mmp, "G811");
  assert.equal(r1.ae, "I633");
  assert.equal(r1.avqPhy, 10);
  assert.equal(r1.csarActs.length, 2);
  assert.equal(r1.ccamActs[0].code, "DEQP003");
});

test("escapeHtml escapes HTML-special characters and getExportFileName sanitizes slugs", () => {
  assert.equal(
    escapeHtml(`<script>alert("x" & 'y')</script>`),
    "&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;",
  );
  assert.equal(escapeHtml(null), "");
  assert.equal(getExportFileName("mon fichier/éà.rhs", "html"), "rapport_rhs_mon_fichier.html");
  assert.equal(getExportFileName("test.txt", "html-anon"), "rapport_rhs_test_anonymise.html");
  assert.equal(getExportFileName("test.txt", "json"), "snapshot_dashboard_test.json");
  assert.equal(getExportFileName("test.txt", "stays-csv"), "synthese_sejours_test.csv");
  assert.equal(getExportFileName("test.txt", "issues-csv"), "anomalies_rhs_test.csv");
});

test("buildDashboardSnapshotJson compacts rawLine and parseDashboardSnapshotJson round-trips cleanly", () => {
  const sample = generateSampleRhsFile();
  const parsed = parseRhsContent(sample.content, sample.fileName);
  const summary = auditAndAnalyzeRhs(parsed);

  const json = buildDashboardSnapshotJson(parsed, summary, {
    hasCodeRefs: true,
    exportedAt: "2026-12-29T10:00:00.000Z",
  });
  const outcome = parseDashboardSnapshotJson(json);
  assert.equal(outcome.ok, true);
  if (!outcome.ok) return;
  assert.equal(outcome.snapshot.schema, RHS_SNAPSHOT_SCHEMA);
  assert.equal(outcome.snapshot.version, RHS_SNAPSHOT_VERSION);
  assert.equal(outcome.snapshot.hasCodeRefs, true);
  assert.equal(outcome.snapshot.source.fileName, parsed.fileName);
  assert.equal(outcome.snapshot.summary.totalStays, summary.totalStays);
  assert.equal(outcome.snapshot.summary.stays[0].records[0].rawLine, "");

  // BOM UTF-8 tolerated
  assert.equal(parseDashboardSnapshotJson(`\uFEFF${json}`).ok, true);
});

test("parseDashboardSnapshotJson rejects invalid JSON, wrong schema/version, and incomplete payloads", () => {
  assert.equal(parseDashboardSnapshotJson("{not valid").ok, false);
  assert.equal(parseDashboardSnapshotJson("[]").ok, false);
  assert.equal(parseDashboardSnapshotJson(JSON.stringify({ schema: "autre", version: 1 })).ok, false);
  assert.equal(
    parseDashboardSnapshotJson(JSON.stringify({ schema: RHS_SNAPSHOT_SCHEMA, version: 99 })).ok,
    false,
  );
  assert.equal(
    parseDashboardSnapshotJson(
      JSON.stringify({
        schema: RHS_SNAPSHOT_SCHEMA,
        version: RHS_SNAPSHOT_VERSION,
        source: { fileName: "x.rhs" },
        summary: { totalStays: 0 },
      }),
    ).ok,
    false,
  );
});

test("buildDashboardHtmlReport includes CSP, escapes XSS, renders charts, and anonymizes IDs", () => {
  const sample = generateSampleRhsFile();
  const parsed = parseRhsContent(sample.content, `<img src=x onerror=alert(1)>.rhs`);
  const summary = auditAndAnalyzeRhs(parsed);
  summary.stays[0].numSejour = `<script>SEJ_XSS</script>`;
  summary.stays[0].mmp = `<b>G811</b>`;

  const html = buildDashboardHtmlReport(parsed, summary, {
    anonymize: false,
    exportedAt: "2026-12-29T10:00:00.000Z",
  });
  assert.ok(html.includes(`http-equiv="Content-Security-Policy"`));
  assert.ok(html.includes(`default-src 'none'`));
  assert.ok(html.includes(`<svg viewBox="0 0 120 120"`));
  assert.equal(html.includes(`<script>SEJ_XSS</script>`), false);
  assert.equal(html.includes(`<img src=x onerror=alert(1)>`), false);
  assert.ok(html.includes(`&lt;script&gt;SEJ_XSS&lt;/script&gt;`));
  assert.ok(html.includes(`&lt;b&gt;G811&lt;/b&gt;`));

  const anonHtml = buildDashboardHtmlReport(parsed, summary, {
    anonymize: true,
    exportedAt: "2026-12-29T10:00:00.000Z",
  });
  assert.ok(anonHtml.includes("SEJ-0001"));
  assert.equal(anonHtml.includes("SEJ_XSS"), false);
  assert.ok(anonHtml.includes("Identifiants de séjour anonymisés"));
});

test("interactive HTML export safely embeds JSON, strips rawLine, and deeply anonymizes stay IDs", () => {
  assert.equal(
    safeJsonForScript({ s: `</script><img src=x>&\u2028\u2029` }).includes("</script>"),
    false,
  );
  assert.equal(
    getExportFileName("demo.rhs", "html-interactive"),
    "rapport_rhs_demo_interactif.html",
  );
  assert.equal(
    getExportFileName("demo.rhs", "html-interactive-anon"),
    "rapport_rhs_demo_interactif_anonymise.html",
  );

  const sample = generateSampleRhsFile();
  const parsed = parseRhsContent(sample.content, "demo.rhs");
  const summary = auditAndAnalyzeRhs(parsed);
  const origId = summary.stays[0].numSejour;
  summary.stays[0].mmp = `</script><script>alert(1)</script>`;

  const html = buildInteractiveDashboardHtmlReport(parsed, summary, {
    anonymize: false,
    exportedAt: "2026-12-29T10:00:00.000Z",
  });
  assert.ok(html.includes(`http-equiv="Content-Security-Policy"`));
  assert.ok(html.includes(`default-src 'none'`));
  assert.ok(html.includes(`<script id="rhs-data" type="application/json">`));
  assert.equal(html.includes(`</script><script>alert(1)</script>`), false);
  assert.ok(html.includes(`\\u003c/script\\u003e`));

  // Ensure rawLine content was stripped
  const match = html.match(/<script id="rhs-data" type="application\/json">([\s\S]*?)<\/script>/);
  assert.ok(match);
  const data = JSON.parse(match[1]);
  assert.equal(data.summary.stays[0].records[0].rawLine, "");

  // Ensure anonymize removes original stay ID everywhere (stays, records, issues)
  const anonHtml = buildInteractiveDashboardHtmlReport(parsed, summary, {
    anonymize: true,
    exportedAt: "2026-12-29T10:00:00.000Z",
  });
  const anonMatch = anonHtml.match(/<script id="rhs-data" type="application\/json">([\s\S]*?)<\/script>/);
  assert.ok(anonMatch);
  assert.equal(anonMatch[1].includes(origId), false);
  assert.ok(anonMatch[1].includes("SEJ-0001"));
  assert.ok(anonHtml.includes("Identifiants anonymisés"));
});

test("share link excludes individual patient records and round-trips plain and AES-GCM encrypted hashes", async () => {
  const sample = generateSampleRhsFile();
  const parsed = parseRhsContent(sample.content, "SMR_Q1.rhs");
  const summary = auditAndAnalyzeRhs(parsed);
  const firstStayId = summary.stays[0].numSejour;

  const payload = buildAggregatedSharePayload(parsed, summary, {
    title: "SMR Q1 2026 — Synthèse",
    exportedAt: "2026-12-29T12:00:00.000Z",
  });
  const payloadStr = JSON.stringify(payload);
  assert.equal(payloadStr.includes(firstStayId), false);
  assert.equal("stays" in payload.summary, false);
  assert.equal("issues" in payload.summary, false);

  // Plain compressed hash round-trip
  const plainHash = await encodeShareHash(payload);
  assert.equal(isShareHash(plainHash), true);
  assert.ok(plainHash.startsWith(`${RHS_SHARE_HASH_PREFIX}v1.p.`));
  const plainRes = await decodeShareHash(plainHash);
  assert.equal(plainRes.kind, "ready");
  if (plainRes.kind === "ready") {
    assert.equal(plainRes.encrypted, false);
    assert.equal(plainRes.payload.title, "SMR Q1 2026 — Synthèse");
    assert.equal(plainRes.payload.summary.totalStays, summary.totalStays);
    const restoredSummary = sharePayloadToSummary(plainRes.payload);
    assert.equal(restoredSummary.stays.length, 0);
    assert.equal(restoredSummary.totalPresenceDays, summary.totalPresenceDays);
  }

  // AES-256-GCM encrypted hash round-trip
  const encHash = await encodeShareHash(payload, { password: "secret-dim-2026!" });
  assert.ok(encHash.startsWith(`${RHS_SHARE_HASH_PREFIX}v1.e.`));
  const needPwd = await decodeShareHash(encHash);
  assert.equal(needPwd.kind, "needs_password");

  const wrongPwd = await decodeShareHash(encHash, { password: "wrong-password" });
  assert.equal(wrongPwd.kind, "error");

  const okEnc = await decodeShareHash(encHash, { password: "secret-dim-2026!" });
  assert.equal(okEnc.kind, "ready");
  if (okEnc.kind === "ready") {
    assert.equal(okEnc.encrypted, true);
    assert.equal(okEnc.payload.summary.totalRhs, summary.totalRhs);
  }

  // Corrupted / unsupported hashes
  assert.equal((await decodeShareHash("#autre=123")).kind, "none");
  assert.equal((await decodeShareHash("#rhs=v9.p.abc")).kind, "error");
  assert.equal((await decodeShareHash("#rhs=v1.p.invalid!chars")).kind, "error");
});

test("audit detects HDJ_WEEKEND, HTP_ZERO_VENUE, HC_JP_MISMATCH, GME_HETEROGENEOUS, and INTENSITY_OUT_OF_RANGE", () => {
  const lines = [
    // HTP samedi (HDJ_WEEKEND) + intensité hors grille (X)
    serializeSmrFixedLine({
      finess: "750100042", numSejour: "HDJ_STAY_999", numSemaine: "022026",
      dateNaissanceIso: "1972-03-10", sexe: "2", dateEntreeIso: "2026-01-05", dateSortieIso: "2026-01-11",
      typeHospCode: "2", presence: "1010010", avq: "111111", fppc: "Z501", mmp: "M545",
      gme: "0840XA0", csarActs: [{ code: "01A0101", intervenant: "11", points: 10, count: 1 }],
    }),
    // HTP 0 venue (HTP_ZERO_VENUE)
    serializeSmrFixedLine({
      finess: "750100042", numSejour: "HDJ_ZERO", numSemaine: "022026",
      dateNaissanceIso: "1970-01-01", sexe: "1", dateEntreeIso: "2026-01-05", dateSortieIso: "2026-01-11",
      typeHospCode: "2", presence: "0000000", avq: "111111", fppc: "Z501", mmp: "M545",
      gme: "0840JA0",
    }),
    // HC GME hétérogènes + écart JP vs nuitées (10 JP vs 13 nuitées) + AVQ amélioré
    serializeSmrFixedLine({
      finess: "750100042", numSejour: "HC_HETERO", numSemaine: "022026",
      dateNaissanceIso: "1958-01-01", sexe: "1", dateEntreeIso: "2026-01-05", dateSortieIso: "2026-01-18",
      typeHospCode: "1", presence: "1111100", avq: "443322", fppc: "Z501", mmp: "G811", ae: "I633",
      das: ["I10"], gme: "0109TC2", csarActs: [{ code: "01A0101", intervenant: "11", points: 20, count: 3 }],
    }),
    serializeSmrFixedLine({
      finess: "750100042", numSejour: "HC_HETERO", numSemaine: "032026",
      dateNaissanceIso: "1958-01-01", sexe: "1", dateEntreeIso: "2026-01-05", dateSortieIso: "2026-01-18",
      typeHospCode: "1", presence: "1111100", avq: "221111", fppc: "Z501", mmp: "G811", ae: "I633",
      das: ["I10", "E119"], gme: "0109SB1", csarActs: [{ code: "01A0101", intervenant: "11", points: 15, count: 2 }],
    }),
    // HC intensité + lourdeur hors grille (0109ZZ1)
    serializeSmrFixedLine({
      finess: "750100042", numSejour: "HC_BADINT", numSemaine: "022026",
      dateNaissanceIso: "1960-01-01", sexe: "2", dateEntreeIso: "2026-01-05", dateSortieIso: "2026-01-12",
      typeHospCode: "1", presence: "1111111", avq: "222222", fppc: "Z501", mmp: "G811",
      gme: "0109ZZ1", csarActs: [{ code: "01A0101", intervenant: "11", points: 12, count: 2 }],
    }),
  ];

  const parsed = parseRhsContent(lines.join("\n"), "runesens_checks.txt");
  const summary = auditAndAnalyzeRhs(parsed);
  const ruleIds = new Set(summary.issues.map((i) => i.ruleId));

  assert.ok(ruleIds.has("HDJ_WEEKEND"));
  assert.ok(ruleIds.has("HTP_ZERO_VENUE"));
  assert.ok(ruleIds.has("HC_JP_MISMATCH"));
  assert.ok(ruleIds.has("GME_HETEROGENEOUS"));
  assert.ok(ruleIds.has("INTENSITY_OUT_OF_RANGE"));

  const heteroStay = summary.stays.find((s) => s.numSejour === "HC_HETERO");
  assert.ok(heteroStay);
  assert.equal(heteroStay.gmeHeterogeneous, true);
  assert.equal(heteroStay.distinctGmeCount, 2);
  assert.equal(heteroStay.jpMatchesNights, false);
  assert.equal(heteroStay.gmeBreakdown?.length, 2);

  // Analytics enrichies
  assert.ok((summary.dms.overall.p25 ?? 0) <= summary.dms.overall.median);
  assert.ok(summary.dms.overall.median <= (summary.dms.overall.p75 ?? Infinity));
  assert.equal(summary.weekdayActivity?.length, 7);
  assert.equal(summary.weekdayActivity?.[5].htpVenues, 1); // Samedi HTP
  assert.equal(summary.avqBreakdown?.items.length, 6);
  assert.equal(summary.avqBreakdown?.improved, 1); // HC_HETERO 18 -> 8
  assert.ok((summary.diagTop?.mmp.length ?? 0) > 0);
  assert.ok((summary.diagTop?.ae.length ?? 0) > 0);
  assert.ok((summary.diagTop?.das.length ?? 0) > 0);
  assert.equal(summary.heterogeneousGmeCount, 1);
  assert.equal(summary.hdjWeekendRhsCount, 1);

  // Share payload conserve les nouveaux agrégats sans aucune donnée patient
  const sharePayload = buildAggregatedSharePayload(parsed, summary);
  const jsonStr = JSON.stringify(sharePayload);
  assert.equal(jsonStr.includes("HC_HETERO"), false);
  assert.equal(jsonStr.includes("HDJ_STAY_999"), false);
  assert.equal(jsonStr.includes("HC_BADINT"), false);
  assert.equal(jsonStr.includes("HDJ_ZERO"), false);
  assert.equal(sharePayload.summary.heterogeneousGmeCount, 1);
  assert.equal(sharePayload.summary.avqBreakdown?.improved, 1);
  assert.equal(sharePayload.summary.weekdayActivity?.length, 7);
});

test("sample dataset triggers new quality rules cleanly", () => {
  const sample = generateSampleRhsFile();
  const parsed = parseRhsContent(sample.content, sample.fileName);
  const summary = auditAndAnalyzeRhs(parsed);
  const ruleIds = new Set(summary.issues.map((i) => i.ruleId));

  assert.ok(ruleIds.has("HDJ_WEEKEND"));
  assert.ok(ruleIds.has("HTP_ZERO_VENUE"));
  assert.ok(ruleIds.has("HC_JP_MISMATCH"));
  assert.ok(ruleIds.has("GME_HETEROGENEOUS"));
  assert.ok((summary.heterogeneousGmeCount ?? 0) >= 1);
  assert.ok((summary.avqBreakdown?.improved ?? 0) > 0);
  assert.ok((summary.diagTop?.mmp.length ?? 0) >= 5);
  assert.ok((summary.intensityHcDistribution?.length ?? 0) >= 2);
  assert.ok((summary.intensityHtpDistribution?.length ?? 0) >= 2);

  const htpStays = summary.stays.filter((s) => s.typeHosp === "HTP");
  const expectedHtpRatio =
    Math.round(
      (htpStays.reduce((acc, s) => acc + s.csarCount, 0) /
        htpStays.reduce((acc, s) => acc + s.presenceDays, 0)) *
        10,
    ) / 10;
  assert.equal(summary.avgCsarActsPerHtpVenue, expectedHtpRatio);
  const sharePayload = buildAggregatedSharePayload(parsed, summary);
  assert.equal(sharePayload.summary.avgCsarActsPerHtpVenue, expectedHtpRatio);
});

test("matchCimSubdivisions matches E119, F10, F10240 (longest key), S7200, and returns empty for A00", () => {
  const rules = getCimSubdivisions();
  assert.equal(rules.length, 63);

  const e119 = matchCimSubdivisions("E11.9", rules);
  assert.equal(e119.length, 2);
  assert.equal(e119[0].pos, 4);
  assert.equal(e119[0].selectedKey, "9");
  assert.equal(e119[1].pos, 5);
  assert.equal(e119[1].selectedKey, null);

  const f10 = matchCimSubdivisions("F10", rules);
  assert.equal(f10.length, 1);
  assert.equal(f10[0].pos, 4);
  assert.equal(f10[0].q4, null);

  const f10240 = matchCimSubdivisions("F10240", rules);
  assert.equal(f10240.length, 2);
  assert.equal(f10240[0].pos, 4);
  assert.equal(f10240[0].selectedKey, "2");
  assert.equal(f10240[1].pos, 5);
  assert.equal(f10240[1].q4, "2");
  assert.equal(f10240[1].selectedKey, "40");

  const s7200 = matchCimSubdivisions("S7200", rules);
  assert.ok(s7200.length >= 1);

  assert.deepEqual(matchCimSubdivisions("A00", rules), []);
});

test("searchCcam2026 finds DEQP003, phase variants when enabled, and 21 CMA acts", () => {
  const base = searchCcam2026({ q: "DEQP003", includePhases: false });
  assert.equal(base.baseCount, 8380);
  assert.equal(base.phaseCount, 508);
  assert.equal(base.cmaCount, 21);
  assert.equal(base.results[0]?.code, "DEQP003");
  assert.match(base.results[0]?.label || "", /Électrocardiographie/i);

  const withoutPhases = searchCcam2026({ q: "AHQP002", includePhases: false });
  assert.equal(withoutPhases.results.some((r) => r.phase), false);

  const withPhases = searchCcam2026({ q: "AHQP002", includePhases: true });
  assert.ok(withPhases.results.some((r) => r.code === "AHQP002-P0"));
  assert.ok(withPhases.results.some((r) => r.code === "AHQP002-P1"));

  const cmaOnly = searchCcam2026({ cmaOnly: true, includePhases: false, limit: 50 });
  assert.equal(cmaOnly.total, 21);
  assert.ok(cmaOnly.results.every((r) => r.isCma));
});

test("getOfficialGmeMeta exposes CM 27 and HC threshold comments", () => {
  const meta = getOfficialGmeMeta();
  assert.equal(meta.cm["27"], "Post-transplantation d'organe");
  assert.match(meta.cm["16"], /tumeurs malignes de siège imprécis ou diffus/i);
  assert.equal(Object.keys(meta.hcCommentsByGn).length, 58);
  assert.match(meta.hcCommentsByGn["0106"], /1_aff_cereb_et_autres/);
});

test("auditAndAnalyzeRhs uses official SMR 2026 CM labels and flags CCAM_UNKNOWN", () => {
  const lines = [
    serializeSmrFixedLine({
      finess: "750100042",
      numSejour: "CM27_STAY",
      numSemaine: "022026",
      dateNaissanceIso: "1970-01-01",
      sexe: "1",
      dateEntreeIso: "2026-01-05",
      dateSortieIso: "2026-01-12",
      typeHospCode: "1",
      presence: "1111111",
      avq: "111111",
      fppc: "Z501",
      mmp: "Z940",
      gme: "2702UA1",
      csarActs: [{ code: "01A0101", intervenant: "11", points: 10, count: 1 }],
      ccamActs: [{ code: "DEQP003" }, { code: "ZZZZ999" }],
    }),
  ];
  const parsed = parseRhsContent(lines.join("\n"), "cm27_ccam.txt");
  const summary = auditAndAnalyzeRhs(parsed, {
    codeRefs: {
      cim: {},
      cmaCcam: {},
      ccamLabels: {
        DEQP003: "Électrocardiographie sur au moins 12 dérivations",
      },
    },
  });

  const cm27 = summary.cmDistribution.find((c) => c.key === "27");
  assert.ok(cm27);
  assert.equal(cm27.label, "CM 27 · Post-transplantation d'organe");

  const ccamIssues = summary.issues.filter((i) => i.ruleId === "CCAM_UNKNOWN");
  assert.equal(ccamIssues.length, 1);
  assert.equal(ccamIssues[0].code, "ZZZZ999");
});

test("rhsClinicalFilters predicates match auditAndAnalyzeRhs summary counts", () => {
  const sample = generateSampleRhsFile();
  const parsed = parseRhsContent(sample.content, sample.fileName);
  const summary = auditAndAnalyzeRhs(parsed);

  // AVQ intra-stay evolution counts must match exactly
  const improved = summary.stays.filter((s) => matchesAvqDeltaFilter(s, "improved")).length;
  const stable = summary.stays.filter((s) => matchesAvqDeltaFilter(s, "stable")).length;
  const worsened = summary.stays.filter((s) => matchesAvqDeltaFilter(s, "worsened")).length;
  assert.equal(improved, summary.avqBreakdown?.improved);
  assert.equal(stable, summary.avqBreakdown?.stable);
  assert.equal(worsened, summary.avqBreakdown?.worsened);
  assert.equal(formatAvqDeltaLabel("improved"), "AVQ : En progrès ↓");

  // Intensity HC & HTP distributions must match stay counts
  for (const row of summary.intensityHcDistribution || []) {
    const matched = summary.stays.filter((s) =>
      matchesIntensityFilter(s, { mode: "HC", code: row.key }),
    ).length;
    assert.equal(matched, row.count, `HC intensity ${row.key}`);
  }
  for (const row of summary.intensityHtpDistribution || []) {
    const matched = summary.stays.filter((s) =>
      matchesIntensityFilter(s, { mode: "HTP", code: row.key }),
    ).length;
    assert.equal(matched, row.count, `HTP intensity ${row.key}`);
  }

  // HC entries & exits per weekday must match exactly
  for (const day of summary.weekdayActivity || []) {
    const hcEntries = summary.stays.filter((s) =>
      matchesWeekdayFilter(s, { kind: "hcEntry", dayIndex: day.dayIndex }),
    ).length;
    const hcExits = summary.stays.filter((s) =>
      matchesWeekdayFilter(s, { kind: "hcExit", dayIndex: day.dayIndex }),
    ).length;
    assert.equal(hcEntries, day.hcEntries, `HC entries day ${day.dayIndex}`);
    assert.equal(hcExits, day.hcExits, `HC exits day ${day.dayIndex}`);
  }

  // HTP venues on Saturday (dayIndex 5) must match weekend stay detection
  const satHtpStays = summary.stays.filter((s) =>
    matchesWeekdayFilter(s, { kind: "htpVenue", dayIndex: 5 }),
  );
  assert.ok(satHtpStays.length > 0);
  assert.equal(
    formatWeekdayFilterLabel({ kind: "htpVenue", dayIndex: 5 }),
    "Venue HTP : Samedi",
  );
  assert.equal(
    formatWeekdayFilterLabel({ kind: "hcEntry", dayIndex: 0 }),
    "Entrée HC : Lundi",
  );
  assert.equal(
    formatWeekdayFilterLabel({ kind: "hcExit", dayIndex: 4 }),
    "Sortie HC : Vendredi",
  );

  // AVQ item score filter finds matching stays
  const hab4 = summary.stays.filter((s) =>
    matchesAvqItemFilter(s, { key: "habillage", score: 4 }),
  );
  assert.ok(hab4.length > 0);
  assert.ok(hab4.every((s) => s.records.some((r) => r.avq.habillage === 4)));
});

test("rhsTemporal builds week/month/year buckets for active stays and computes deltas vs global baseline", () => {
  // ISO week 2026-W01 Thursday is 2026-01-01
  const thuW1 = isoWeekToDate("2026-W01", 3);
  assert.ok(thuW1);
  assert.equal(thuW1.toISOString().slice(0, 10), "2026-01-01");

  const sample = generateSampleRhsFile();
  const parsed = parseRhsContent(sample.content, sample.fileName);
  const summary = auditAndAnalyzeRhs(parsed);

  const weekBuckets = extractTemporalBuckets(summary.stays, "week");
  const monthBuckets = extractTemporalBuckets(summary.stays, "month");
  const yearBuckets = extractTemporalBuckets(summary.stays, "year");
  assert.ok(weekBuckets.length >= 4);
  assert.ok(monthBuckets.length >= 2);
  assert.equal(yearBuckets.length, 1);

  const opts = getGranularityOptions(summary.stays);
  assert.equal(opts.find((o) => o.key === "week")?.count, weekBuckets.length);

  // Sum of RHS across all week buckets must equal total valid RHS
  const totalRhsFromBuckets = weekBuckets.reduce((acc, b) => acc + b.rhsCount, 0);
  assert.equal(totalRhsFromBuckets, summary.totalRhs);

  // Verify all 27 metrics (15 charts + 5 Synthèse KPI + 7 AVQ & Clinique KPI) build cleanly
  for (const metric of [
    "conformity",
    "dms",
    "cm",
    "gn",
    "gme",
    "gl",
    "gs",
    "weekdayHc",
    "weekdayHtp",
    "avq",
    "intensityHc",
    "intensityHtp",
    "topMmp",
    "topAe",
    "topDas",
    "kpiStays",
    "kpiDays",
    "kpiQuality",
    "kpiCsar",
    "kpiValorisation",
    "kpiAge",
    "kpiEntriesExits",
    "kpiDmsIqr",
    "kpiCsarActs",
    "kpiNoCsar",
    "kpiJpMismatch",
    "kpiHtpWeekend",
  ] as const) {
    const model = buildTemporalModel(summary.stays, "week", metric);
    assert.equal(model.buckets.length, weekBuckets.length);
    assert.ok(model.series.length >= 1, `${metric} should have at least 1 series`);
    for (const s of model.series) {
      assert.equal(s.points.length, weekBuckets.length);
      for (const p of s.points) {
        const expectedDelta = Math.round((p.value - p.baseline) * 10) / 10;
        assert.equal(p.delta, expectedDelta, `${metric}/${s.key}/${p.bucketKey}`);
      }
    }
  }

  // AVQ & Clinique KPI strip consistency checks
  const kAge = buildTemporalModel(summary.stays, "week", "kpiAge");
  if (summary.avgAge !== null) {
    assert.equal(kAge.series[0]?.baseline, summary.avgAge);
  }
  const kDmsIqr = buildTemporalModel(summary.stays, "week", "kpiDmsIqr");
  assert.equal(kDmsIqr.series.find((s) => s.key === "median")?.baseline, summary.dms.overall.median);
  assert.equal(kDmsIqr.series.find((s) => s.key === "p25")?.baseline, summary.dms.overall.p25);
  assert.equal(kDmsIqr.series.find((s) => s.key === "p75")?.baseline, summary.dms.overall.p75);

  const kCsarActs = buildTemporalModel(summary.stays, "week", "kpiCsarActs");
  assert.equal(kCsarActs.series.find((s) => s.key === "hc")?.baseline, summary.avgCsarActsPerDay);
  if (summary.avgCsarActsPerHtpVenue !== null && summary.avgCsarActsPerHtpVenue !== undefined) {
    assert.equal(kCsarActs.series.find((s) => s.key === "htp")?.baseline, summary.avgCsarActsPerHtpVenue);
  }

  const kNoCsar = buildTemporalModel(summary.stays, "week", "kpiNoCsar");
  assert.equal(kNoCsar.series[0]?.baseline, summary.weeksWithoutCsarPct ?? 0);

  const kHtpWe = buildTemporalModel(summary.stays, "week", "kpiHtpWeekend");
  assert.equal(kHtpWe.globalData.kind, "kpiHtpWeekend");
  if (kHtpWe.globalData.kind === "kpiHtpWeekend") {
    const sumHtpWe = kHtpWe.globalData.current.items.reduce((a, it) => a + it.total, 0);
    assert.equal(sumHtpWe, summary.hdjWeekendRhsCount ?? 0);
  }

  // gmeDistribution populated when GME codes exist
  if (summary.hasGmeData) {
    assert.ok((summary.gmeDistribution?.length || 0) > 0);
  }

  // KPI strip consistency checks
  const kDays = buildTemporalModel(summary.stays, "week", "kpiDays");
  assert.equal(kDays.globalData.kind, "kpiDays");
  if (kDays.globalData.kind === "kpiDays") {
    const sumDays = kDays.globalData.current.items.reduce((a, it) => a + it.total, 0);
    assert.equal(sumDays, summary.totalPresenceDays);
  }

  const kCsar = buildTemporalModel(summary.stays, "week", "kpiCsar");
  assert.equal(kCsar.series[0]?.baseline, summary.avgCsarPointsPerMonFriDay);

  if (summary.valorisation) {
    const kVal = buildTemporalModel(summary.stays, "week", "kpiValorisation");
    assert.equal(kVal.globalData.kind, "kpiValorisation");
    if (kVal.globalData.kind === "kpiValorisation") {
      const sumDaf = kVal.globalData.current.items.reduce((a, it) => a + it.total, 0);
      // Rounding each bucket to nearest euro can drift by at most 1 € per bucket
      assert.ok(Math.abs(sumDaf - summary.valorisation.totalDaf) <= weekBuckets.length);
    }
  }

  // Conformity baseline matches summary quality distribution
  const conf = buildTemporalModel(summary.stays, "week", "conformity");
  const cleanSeries = conf.series.find((s) => s.key === "clean");
  assert.ok(cleanSeries);
  assert.equal(
    cleanSeries.baseline,
    Math.round((summary.quality.cleanStays / summary.totalStays) * 1000) / 10,
  );
  // Global slice total equals total stays
  assert.equal(conf.globalData.kind, "conformity");
  if (conf.globalData.kind === "conformity") {
    assert.equal(conf.globalData.current.total, summary.totalStays);
  }

  // Weekday HC global entries/exits match summary.weekdayActivity totals
  const wd = summary.weekdayActivity ?? [];
  assert.equal(wd.length, 7);
  const expectedHcEntries = wd.reduce((a, d) => a + d.hcEntries, 0);
  const expectedHcExits = wd.reduce((a, d) => a + d.hcExits, 0);
  const expectedHtpVenues = wd.reduce((a, d) => a + d.htpVenues, 0);

  const wHc = buildTemporalModel(summary.stays, "week", "weekdayHc");
  assert.equal(wHc.globalData.kind, "weekdayHc");
  if (wHc.globalData.kind === "weekdayHc") {
    assert.equal(wHc.globalData.current.hcEntriesTotal, expectedHcEntries);
    assert.equal(wHc.globalData.current.hcExitsTotal, expectedHcExits);
  }

  const wHtp = buildTemporalModel(summary.stays, "week", "weekdayHtp");
  assert.equal(wHtp.globalData.kind, "weekdayHtp");
  if (wHtp.globalData.kind === "weekdayHtp") {
    assert.equal(wHtp.globalData.current.htpVenuesTotal, expectedHtpVenues);
  }

  // Diagnosis ranking resolves optional CIM-10 labels via codeRefs
  const mmpPlain = buildTemporalModel(summary.stays, "week", "topMmp");
  assert.equal(mmpPlain.globalData.kind, "topMmp");
  if (mmpPlain.globalData.kind === "topMmp") {
    const firstCode = mmpPlain.globalData.current.rows[0]?.code;
    assert.ok(firstCode);
    const mmpWithRef = buildTemporalModel(summary.stays, "week", "topMmp", {
      codeRefs: {
        cim: {
          [firstCode]: {
            code: firstCode,
            displayCode: "TEST.1",
            short: "Libellé de test",
            ssr: "OOO",
            cm: "01",
            cma: false,
            secIntent: false,
            usage: "",
          },
        },
        cmaCcam: {},
      },
    });
    assert.equal(mmpWithRef.globalData.kind, "topMmp");
    if (mmpWithRef.globalData.kind === "topMmp") {
      const matched = mmpWithRef.globalData.current.rows.find((r) => r.code === firstCode);
      assert.equal(matched?.displayCode, "TEST.1");
      assert.equal(matched?.short, "Libellé de test");
    }
  }
});



