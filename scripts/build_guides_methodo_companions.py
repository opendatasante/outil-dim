"""Génère les versions compagnon ouvertes (TXT UTF-8 / JSON) des guides
méthodologiques PMSI (SMR 2025–2027, MCO 2026–2027, HAD 2027) classés dans
data/input/Guides-Methodologiques/, met à jour latest/ (manifest.json) et
README.md, et produit data/generated/guides_methodo_history.json avec les
sommaires structurés et les diffs par section entre versions.

Réutilise le parseur PDF 1.7 pur Python de scripts/build_notices_companions.py.
"""

from __future__ import annotations

import difflib
import json
import os
import re
import shutil
import sys
import unicodedata
from datetime import datetime, timezone
from typing import Any

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(SCRIPT_DIR)
sys.path.insert(0, SCRIPT_DIR)

from build_notices_companions import extract_pdf_pages, sha256_file  # noqa: E402

GUIDES_DIR = os.path.join(ROOT, "data", "input", "Guides-Methodologiques")
LATEST_DIR = os.path.join(GUIDES_DIR, "latest")
OUT_JSON = os.path.join(ROOT, "data", "generated", "guides_methodo_history.json")

DOCS: list[dict[str, Any]] = [
    {
        "id": "smr-2025-prov",
        "champ": "SMR",
        "year": "2025",
        "version": "Provisoire (déc. 2024)",
        "isOfficial": False,
        "shortTitle": "SMR 2025 prov.",
        "title": "Guide méthodologique SMR 2025 — Version provisoire",
        "originalName": "guide_methodologique_smr_2025_versionprovisoire.pdf",
        "relPath": "SMR/2025/guide_methodo_smr_2025_provisoire.pdf",
        "latestStem": None,
    },
    {
        "id": "smr-2025-jo",
        "champ": "SMR",
        "year": "2025",
        "version": "Annexe III JO (définitive)",
        "isOfficial": True,
        "shortTitle": "SMR 2025 JO",
        "title": "Guide méthodologique SMR 2025 — Annexe III JO",
        "originalName": "sprh2335342a_annexe_iii_25_1.pdf",
        "relPath": "SMR/2025/guide_methodo_smr_2025_jo_annexe_iii.pdf",
        "latestStem": None,
    },
    {
        "id": "smr-2026-prov",
        "champ": "SMR",
        "year": "2026",
        "version": "Provisoire (12/12/2025)",
        "isOfficial": False,
        "shortTitle": "SMR 2026 prov.",
        "title": "Guide méthodologique SMR 2026 — Version provisoire",
        "originalName": "guide_methodologique_smr_2026_version_provisoire_121225.pdf",
        "relPath": "SMR/2026/guide_methodo_smr_2026_provisoire.pdf",
        "latestStem": None,
    },
    {
        "id": "smr-2026-jo",
        "champ": "SMR",
        "year": "2026",
        "version": "Annexe III JO (définitive)",
        "isOfficial": True,
        "shortTitle": "SMR 2026 JO",
        "title": "Guide méthodologique SMR 2026 — Annexe III JO",
        "originalName": "SPRH2335342A_Annexe III_26.pdf",
        "relPath": "SMR/2026/guide_methodo_smr_2026_jo_annexe_iii.pdf",
        "latestStem": "guide_methodo_smr_definitif",
    },
    {
        "id": "smr-2027-prov",
        "champ": "SMR",
        "year": "2027",
        "version": "Provisoire V1",
        "isOfficial": False,
        "shortTitle": "SMR 2027 prov. V1",
        "title": "Guide méthodologique SMR 2027 — Version provisoire V1",
        "originalName": "Guide Méthodologique SMR 2027 provisoire V1.pdf",
        "relPath": "SMR/2027/guide_methodo_smr_2027_provisoire_v1.pdf",
        "latestStem": "guide_methodo_smr",
    },
    {
        "id": "mco-2026-prov",
        "champ": "MCO",
        "year": "2026",
        "version": "Provisoire (déc. 2025)",
        "isOfficial": False,
        "shortTitle": "MCO 2026 prov.",
        "title": "Guide méthodologique MCO 2026 — Version provisoire",
        "originalName": "guide_methodo_mco_2026_version_provisoire.pdf",
        "relPath": "MCO/2026/guide_methodo_mco_2026_provisoire.pdf",
        "latestStem": None,
    },
    {
        "id": "mco-2026-bo",
        "champ": "MCO",
        "year": "2026",
        "version": "BO définitif (17/04/2026)",
        "isOfficial": True,
        "shortTitle": "MCO 2026 BO",
        "title": "Guide méthodologique MCO 2026 — Version définitive BO",
        "originalName": "Guide méthodo MCO_2026_BO_170426.pdf",
        "relPath": "MCO/2026/guide_methodo_mco_2026_bo_definitif.pdf",
        "latestStem": "guide_methodo_mco_definitif",
    },
    {
        "id": "mco-2027-prov",
        "champ": "MCO",
        "year": "2027",
        "version": "Provisoire 2027",
        "isOfficial": False,
        "shortTitle": "MCO 2027 prov.",
        "title": "Guide méthodologique MCO 2027 — Version provisoire",
        "originalName": "Guide méthodologique MCO 2027 VersionProvisoire.pdf",
        "relPath": "MCO/2027/guide_methodo_mco_2027_provisoire.pdf",
        "latestStem": "guide_methodo_mco",
    },
    {
        "id": "had-2027-prov",
        "champ": "HAD",
        "year": "2027",
        "version": "Provisoire V2",
        "isOfficial": False,
        "shortTitle": "HAD 2027 prov. V2",
        "title": "Guide méthodologique HAD 2027 — Version provisoire V2",
        "originalName": "Guide_HAD_2027_provisoire_V2.pdf",
        "relPath": "HAD/2027/guide_methodo_had_2027_provisoire_v2.pdf",
        "latestStem": "guide_methodo_had",
    },
]

TRANSITIONS: list[dict[str, str]] = [
    {
        "id": "smr-2026-to-2027",
        "champ": "SMR",
        "label": "SMR 2026 JO → 2027 prov. V1",
        "fromDocId": "smr-2026-jo",
        "toDocId": "smr-2027-prov",
    },
    {
        "id": "smr-2025-to-2026",
        "champ": "SMR",
        "label": "SMR 2025 JO → 2026 JO",
        "fromDocId": "smr-2025-jo",
        "toDocId": "smr-2026-jo",
    },
    {
        "id": "smr-2026-prov-to-jo",
        "champ": "SMR",
        "label": "SMR 2026 prov. → 2026 JO",
        "fromDocId": "smr-2026-prov",
        "toDocId": "smr-2026-jo",
    },
    {
        "id": "smr-2025-prov-to-jo",
        "champ": "SMR",
        "label": "SMR 2025 prov. → 2025 JO",
        "fromDocId": "smr-2025-prov",
        "toDocId": "smr-2025-jo",
    },
    {
        "id": "mco-2026-to-2027",
        "champ": "MCO",
        "label": "MCO 2026 BO → 2027 prov.",
        "fromDocId": "mco-2026-bo",
        "toDocId": "mco-2027-prov",
    },
    {
        "id": "mco-2026-prov-to-bo",
        "champ": "MCO",
        "label": "MCO 2026 prov. → 2026 BO",
        "fromDocId": "mco-2026-prov",
        "toDocId": "mco-2026-bo",
    },
]

ROMAN_RE = re.compile(r"^(I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)\.\s+(.+)$")
SUBNUM_RE = re.compile(r"^(\d+(?:\.\d+)?)\s*\.?\s+([A-ZÉÈÊÀÂÎÏÔÙÛÇŒ«].{4,120})$")
DOT_LEADER_RE = re.compile(r"(?:\s*\.\s*){4,}\s*(\d{1,3})\s*$")
ANNEXE_TOC_RE = re.compile(r"^(ANNEXE\s+\d+[^.]{0,120}?)(?:\s*\.\s*){3,}\s*(\d{1,3})\s*$", re.I)


def clean_pdf_text(text: str) -> str:
    # Retire les marqueurs de langue Word/PDF collés ("fr-FRfr-FR...")
    t = re.sub(r"(?:fr-FR)+", "", text)
    # Normalise espaces insécables
    t = t.replace("\xa0", " ").replace("\u202f", " ").replace("\u200b", "")
    # Normalise apostrophes typographiques doubles
    t = re.sub(r"[ \t]+", " ", t)
    t = re.sub(r"\n{3,}", "\n\n", t)
    return t.strip()


def fold_text(s: str) -> str:
    s = unicodedata.normalize("NFD", s)
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", s.lower()).strip()


def norm_heading_key(title: str) -> str:
    t = re.sub(r"\s+", " ", title).strip()
    t = re.sub(r"\b([A-ZÉÈÊÀÂÎÏÔÙÛÇ])\s+(?=[A-ZÉÈÊÀÂÎÏÔÙÛÇ]\b)", r"\1", t)
    return fold_text(t)


MCO_HEADING_REPLACEMENTS = [
    ("DÉFINITI O NS", "DÉFINITIONS"),
    ("DEFINITI O NS", "DÉFINITIONS"),
    ("REC U EIL", "RECUEIL"),
    ("P RE STA TIONS I NTE RÉ TAB LI SSE MENTS", "PRESTATIONS INTERÉTABLISSEMENTS"),
    ("P RE STA TIONS I NTE RACT IVIT ÉS", "PRESTATIONS INTERACTIVITÉS"),
    ("P RE STA TIONS I NTE RACT IVIT ES", "PRESTATIONS INTERACTIVITÉS"),
    ("DI S PO S ITIF", "DISPOSITIF"),
    ("ME S URES TRA NSI TOI RES", "MESURES TRANSITOIRES"),
    ("TRA NSMISSI O N", "TRANSMISSION"),
    ("CH A I N A GE", "CHAÎNAGE"),
    ("C H A I N A G E", "CHAÎNAGE"),
    ("A NO N YM E", "ANONYME"),
    ("CO N FIDE NTIAL IT É", "CONFIDENTIALITÉ"),
    ("CO N SERVA TIO N", "CONSERVATION"),
    ("RE S PONSA BIL IT ÉS", "RESPONSABILITÉS"),
    ("Q UAL IT É", "QUALITÉ"),
    ("HI ÉRARCHIS A TIO N", "HIÉRARCHISATION"),
    ("P RO D UCT I ON", "PRODUCTION"),
    ("PRO D UCT I ON", "PRODUCTION"),
    ("IN F ORM AT IONS", "INFORMATIONS"),
    ("REL A TIVES", "RELATIVES"),
    ("M ÉD E CINE", "MÉDECINE"),
    ("CHIR U RGIE", "CHIRURGIE"),
    ("O B STÉTR I Q UE", "OBSTÉTRIQUE"),
    ("D ONTO LO G IE", "ODONTOLOGIE"),
    ("ÉTABLI SSE ME NT", "ÉTABLISSEMENT"),
    ("ÉTABLI SSE ME NTS", "ÉTABLISSEMENTS"),
    ("R È VISION", "RÉVISION"),
    ("G R OUPES", "GROUPES"),
    ("H O M OGÈNES", "HOMOGÈNES"),
    ("M A L A DES", "MALADES"),
    ("T A RIF A TION", "TARIFICATION"),
    ("C L A SSIFIC A TION", "CLASSIFICATION"),
    ("C O D A GE", "CODAGE"),
    ("D I A GNOSTICS", "DIAGNOSTICS"),
    ("P RINCIPES", "PRINCIPES"),
    ("P RÉSENT A TION", "PRÉSENTATION"),
    ("F ICHIERS", "FICHIERS"),
    ("A SSOCIÉS", "ASSOCIÉS"),
    ("C OMP LÉMENT A IRES", "COMPLÉMENTAIRES"),
    ("S ÉJOURS", "SÉJOURS"),
    ("C O N S IGNES", "CONSIGNES"),
    ("P A RTICULIÈRES", "PARTICULIÈRES"),
    ("A NNEXES", "ANNEXES"),
    ("U TILISÉ", "UTILISÉ"),
    ("I NFORMATIQUES", "INFORMATIQUES"),
]


def clean_heading_display(title: str) -> str:
    t = re.sub(r"(?:fr-FR)+", "", title)
    t = re.sub(r"\.{3,}.*$", "", t)
    t = re.sub(r"\s+", " ", t).strip(" .-–—:\t")
    for bad, good in MCO_HEADING_REPLACEMENTS:
        t = t.replace(bad, good)
    # Rejoint les fragments majuscules isolés restants (ex: "D ÉFINITIONS" -> "DÉFINITIONS")
    t = re.sub(r"\b([A-ZÉÈÊÀÂÎÏÔÙÛÇ])\s+([A-ZÉÈÊÀÂÎÏÔÙÛÇ]{2,})\b", lambda m: m.group(1) + m.group(2) if m.group(1) not in ("A", "À", "L", "D", "N", "S", "C", "Y", "E", "O") else m.group(0), t)
    t = re.sub(r"\b([A-ZÉÈÊÀÂÎÏÔÙÛÇ]{2,})\s+([A-ZÉÈÊÀÂÎÏÔÙÛÇ])\b", lambda m: m.group(1) + m.group(2) if m.group(2) not in ("A", "À", "Y", "O", "C", "D") else m.group(0), t)
    t = re.sub(r"\s+\)", ")", t)
    t = re.sub(r"\(\s+", "(", t)
    return t[:140]


def detect_toc_from_pages(pages: list[str]) -> list[dict[str, Any]]:
    """Détecte le sommaire à partir des pages de table des matières (p.4–p.11)
    puis ajuste le numéro de page PDF réel via offset page imprimée -> page PDF."""
    raw_entries: list[dict[str, Any]] = []
    toc_pages_idx = range(2, min(12, len(pages)))
    toc_started = False
    for idx in toc_pages_idx:
        p_txt = clean_pdf_text(pages[idx])
        if "SOMMAIRE" in p_txt.upper() or "TABLE DES MATI" in p_txt.upper():
            toc_started = True
        if not toc_started:
            continue
        # Remplace les suites de points espacés par un séparateur net
        norm_p = re.sub(r"(?:\s*\.\s*){4,}", " .... ", p_txt)
        # Découpe juste après chaque numéro de page en fin d'entrée de sommaire
        norm_p = re.sub(
            r"\.\.\.\.\s*(\d{1,3})\s*(?=(?:I{1,3}V?|VI{0,3}|IX|XI{0,2}\.?|ANNEXE|\d+(?:\.\d+)*\.?\s+[A-ZÉÈÊÀÂÎÏÔÙÛÇ]))",
            r".... \1\n",
            norm_p,
        )
        lines = [ln.strip() for ln in norm_p.splitlines() if ln.strip()]
        for ln in lines:
            m = DOT_LEADER_RE.search(ln)
            if not m:
                continue
            printed_page = int(m.group(1))
            if printed_page <= 0 or printed_page > len(pages) + 12:
                continue
            head = ln[: m.start()].strip()
            # Retire un éventuel "SOMMAIRE" ou chiffre romain de numéro de page collé devant
            head = re.sub(r"^(?:[IVX]+\s+)?SOMMAIRE\s*", "", head, flags=re.I).strip()
            head = clean_heading_display(head)
            if len(head) < 4:
                continue
            # Niveau : 1 = chapitre romain ou ANNEXE, 2 = section numérotée X (avec ou sans point), 3 = X.Y
            rm = re.match(r"^(I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII)\.\s+", head)
            if rm:
                level = 1
                code = rm.group(1)
            elif head.upper().startswith("ANNEXE"):
                level = 1
                am = re.match(r"^(ANNEXE\s+\d+)", head, re.I)
                code = am.group(1).upper() if am else "ANNEXE"
            else:
                sm = re.match(r"^(\d+\.\d+)\b", head)
                if sm:
                    level = 3
                    code = sm.group(1)
                else:
                    sm2 = re.match(r"^(\d+)\.?\s+[A-ZÉÈÊÀÂÎÏÔÙÛÇ]", head)
                    if sm2:
                        level = 2
                        code = sm2.group(1)
                    else:
                        continue
            if level > 2:
                continue
            raw_entries.append({"level": level, "code": code, "title": head, "printedPage": printed_page})
        # Stoppe dès qu'une page après le sommaire n'a plus de points de suite
        if idx >= 5 and raw_entries and norm_p.count("....") < 2:
            break

    # Estime l'offset page PDF - page imprimée
    offset = 0
    for idx in range(5, min(22, len(pages))):
        p_txt = clean_pdf_text(pages[idx])
        first_line = p_txt[:300]
        if re.search(r"\bCHAPITRE\s+I\b|\bI\.\s+PRODUCTION\b|\bI\.\s*PR[ÉE]SENTATION\b", first_line, re.I):
            offset = idx
            break
    if offset == 0:
        for idx in range(6, min(18, len(pages))):
            p_txt = clean_pdf_text(pages[idx])
            if re.search(r"CHAMP DE RECUEIL|CHAMP DU RECUEIL|TYPES DE RECUEIL", p_txt[:700], re.I):
                offset = idx
                break

    if not raw_entries:
        return detect_headings_fallback(pages)

    first_printed = raw_entries[0]["printedPage"]
    page_shift = max(0, (offset + 1) - first_printed) if offset > 0 else 7

    seen: set[tuple[str, int]] = set()
    sections: list[dict[str, Any]] = []
    for e in raw_entries:
        pdf_page = max(1, min(len(pages), e["printedPage"] + page_shift))
        key = (norm_heading_key(e["title"]), e["level"])
        if key in seen:
            continue
        seen.add(key)
        sections.append(
            {
                "code": e["code"],
                "title": e["title"],
                "level": e["level"],
                "page": pdf_page,
                "printedPage": e["printedPage"],
            }
        )
    sections.sort(key=lambda s: (s["page"], s["level"]))
    return sections


def detect_headings_fallback(pages: list[str]) -> list[dict[str, Any]]:
    sections: list[dict[str, Any]] = []
    seen: set[str] = set()
    for i, raw in enumerate(pages):
        p_txt = clean_pdf_text(raw)
        if i < 6 or len(p_txt) < 40:
            continue
        lines = [ln.strip() for ln in p_txt.splitlines() if ln.strip()]
        for ln in lines[:12]:
            if len(ln) > 120 or "...." in ln:
                continue
            rm = re.match(r"^(I|II|III|IV|V|VI|VII|VIII|IX|X)\.\s+([A-ZÉÈÊÀÂÎÏÔÙÛÇŒ][A-ZÉÈÊÀÂÎÏÔÙÛÇŒ\s'’,–-]{6,})$", ln)
            am = re.match(r"^(ANNEXE\s+\d+)\s*[-–—:.]?\s*(.{4,100})$", ln, re.I)
            if rm:
                title = clean_heading_display(ln)
                k = norm_heading_key(title)
                if k not in seen:
                    seen.add(k)
                    sections.append({"code": rm.group(1), "title": title, "level": 1, "page": i + 1, "printedPage": None})
            elif am:
                title = clean_heading_display(ln)
                k = norm_heading_key(title)
                if k not in seen:
                    seen.add(k)
                    sections.append({"code": am.group(1).upper(), "title": title, "level": 1, "page": i + 1, "printedPage": None})
    return sections


def build_section_chunks(pages: list[str], sections: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Construit des blocs texte par section principale (niveau 1 et 2) pour calculer un diff structuré."""
    if not sections:
        return []
    # Privilégie les sections de niveau 1 si peu nombreuses, sinon niveau 2 + 1
    chosen = [s for s in sections if s["level"] <= 2]
    chunks: list[dict[str, Any]] = []
    for idx, sec in enumerate(chosen):
        start_p = sec["page"]
        end_p = chosen[idx + 1]["page"] - 1 if idx + 1 < len(chosen) else len(pages)
        end_p = max(start_p, min(end_p, start_p + 25))
        text = "\n".join(clean_pdf_text(pages[p - 1]) for p in range(start_p, end_p + 1))
        chunks.append(
            {
                "code": sec["code"],
                "title": sec["title"],
                "level": sec["level"],
                "page": start_p,
                "endPage": end_p,
                "text": text,
                "key": norm_heading_key(re.sub(r"^(?:I|II|III|IV|V|VI|VII|VIII|IX|X|XI|XII|\d+)\.?\s+", "", sec["title"])),
            }
        )
    return chunks


def normalize_for_diff(text: str) -> list[str]:
    # Découpe en phrases / lignes comparables en ignorant numéros de page isolés et espaces multiples
    t = re.sub(r"\s+", " ", text).strip()
    parts = re.split(r"(?<=[.!?])\s+(?=[A-ZÉÈÊÀÂÎÏÔÙÛÇŒ«•\-])", t)
    out: list[str] = []
    for p in parts:
        p = p.strip()
        if len(p) < 25:
            continue
        # Ignore en-têtes/pieds de page courants
        if re.match(r"^GUIDE M[ÉE]THODOLOGIQUE\b", p, re.I) and len(p) < 160:
            continue
        if re.match(r"^(?:MCO|SMR|HAD)\s*[-–]?\s*\d{4}\b", p) and len(p) < 80:
            continue
        out.append(p[:420])
    return out


def compute_transition_diff(
    meta: dict[str, str],
    from_doc: dict[str, Any],
    to_doc: dict[str, Any],
    from_pages: list[str],
    to_pages: list[str],
) -> dict[str, Any]:
    from_chunks = build_section_chunks(from_pages, from_doc["sections"])
    to_chunks = build_section_chunks(to_pages, to_doc["sections"])

    from_by_key: dict[str, dict[str, Any]] = {}
    for c in from_chunks:
        if c["key"] and c["key"] not in from_by_key:
            from_by_key[c["key"]] = c
    to_by_key: dict[str, dict[str, Any]] = {}
    for c in to_chunks:
        if c["key"] and c["key"] not in to_by_key:
            to_by_key[c["key"]] = c

    diffs: list[dict[str, Any]] = []
    matched_from: set[str] = set()

    for key, tc in to_by_key.items():
        fc = from_by_key.get(key)
        if not fc:
            # Essaie un appariement flou (>= 0.80) par titre normalisé
            best_k, best_r = None, 0.0
            for fk in from_by_key:
                if fk in matched_from:
                    continue
                r = difflib.SequenceMatcher(None, fk, key).ratio()
                if r > best_r:
                    best_k, best_r = fk, r
            if best_k and best_r >= 0.78:
                fc = from_by_key[best_k]
                matched_from.add(best_k)
        else:
            matched_from.add(key)

        if not fc:
            preview = re.sub(r"\s+", " ", tc["text"]).strip()[:360]
            diffs.append(
                {
                    "status": "added",
                    "code": tc["code"],
                    "title": tc["title"],
                    "fromPage": None,
                    "toPage": tc["page"],
                    "addedCount": 1,
                    "removedCount": 0,
                    "ratio": 0.0,
                    "addedSamples": [preview] if preview else [],
                    "removedSamples": [],
                }
            )
            continue

        a_lines = normalize_for_diff(fc["text"])
        b_lines = normalize_for_diff(tc["text"])
        a_norm = [fold_text(x) for x in a_lines]
        b_norm = [fold_text(x) for x in b_lines]
        a_set = set(a_norm)
        b_set = set(b_norm)

        # Phrases réellement nouvelles / supprimées (non présentes ailleurs dans la section)
        added_raw = [b_lines[i] for i, n in enumerate(b_norm) if n and n not in a_set]
        removed_raw = [a_lines[i] for i, n in enumerate(a_norm) if n and n not in b_set]

        # Filtre les micro-différences d'encodage (ex: 1 espace ou tiret)
        def meaningful(items: list[str], other_blob: str) -> list[str]:
            res: list[str] = []
            seen_local: set[str] = set()
            for it in items:
                k = fold_text(it)
                if not k or k in seen_local or len(k) < 25:
                    continue
                if k in other_blob:
                    continue
                seen_local.add(k)
                res.append(it)
            return res

        a_blob = " ".join(a_norm)
        b_blob = " ".join(b_norm)
        added_clean = meaningful(added_raw, a_blob)
        removed_clean = meaningful(removed_raw, b_blob)

        if not added_clean and not removed_clean:
            continue

        ratio = round(difflib.SequenceMatcher(None, a_norm[:120], b_norm[:120]).ratio(), 3)
        if ratio >= 0.995 and len(added_clean) == 0 and len(removed_clean) == 0:
            continue

        diffs.append(
            {
                "status": "modified",
                "code": tc["code"],
                "title": tc["title"],
                "fromPage": fc["page"],
                "toPage": tc["page"],
                "addedCount": len(added_clean),
                "removedCount": len(removed_clean),
                "ratio": ratio,
                "addedSamples": added_clean[:4],
                "removedSamples": removed_clean[:4],
            }
        )

    for key, fc in from_by_key.items():
        if key in matched_from:
            continue
        preview = re.sub(r"\s+", " ", fc["text"]).strip()[:360]
        diffs.append(
            {
                "status": "removed",
                "code": fc["code"],
                "title": fc["title"],
                "fromPage": fc["page"],
                "toPage": None,
                "addedCount": 0,
                "removedCount": 1,
                "ratio": 0.0,
                "addedSamples": [],
                "removedSamples": [preview] if preview else [],
            }
        )

    # Trie : ajoutés/modifiés majeurs puis page
    diffs.sort(key=lambda d: (0 if d["status"] == "added" else 1 if d["status"] == "modified" else 2, d["toPage"] or d["fromPage"] or 999))
    stats = {
        "added": sum(1 for d in diffs if d["status"] == "added"),
        "modified": sum(1 for d in diffs if d["status"] == "modified"),
        "removed": sum(1 for d in diffs if d["status"] == "removed"),
        "totalChanges": len(diffs),
        "fromPages": from_doc["pageCount"],
        "toPages": to_doc["pageCount"],
        "fromWords": from_doc["wordCount"],
        "toWords": to_doc["wordCount"],
    }
    return {
        "id": meta["id"],
        "champ": meta["champ"],
        "label": meta["label"],
        "fromDocId": meta["fromDocId"],
        "toDocId": meta["toDocId"],
        "stats": stats,
        "diffs": diffs[:80],
    }


def write_txt_companion(path: str, title: str, pages: list[str]) -> None:
    with open(path, "w", encoding="utf-8") as f:
        f.write(f"# {title}\n")
        f.write(f"# Pages : {len(pages)}\n\n")
        for idx, p in enumerate(pages, 1):
            f.write(f"\n===== PAGE {idx} =====\n")
            f.write(clean_pdf_text(p) + "\n")


def main() -> None:
    os.makedirs(LATEST_DIR, exist_ok=True)
    docs_meta: list[dict[str, Any]] = []
    pages_by_id: dict[str, list[str]] = {}
    manifest_entries: list[dict[str, Any]] = []

    for spec in DOCS:
        pdf_path = os.path.join(GUIDES_DIR, spec["relPath"])
        if not os.path.exists(pdf_path):
            raise FileNotFoundError(f"PDF introuvable : {pdf_path}")
        stem_path = os.path.splitext(pdf_path)[0]
        txt_path = stem_path + ".txt"
        json_path = stem_path + ".json"

        print(f"Extraction {spec['id']} ({spec['relPath']})...")
        raw_pages = extract_pdf_pages(pdf_path)
        pages = [clean_pdf_text(p) for p in raw_pages]
        sections = detect_toc_from_pages(raw_pages)
        word_count = sum(len(p.split()) for p in pages)
        size_bytes = os.path.getsize(pdf_path)
        sha = sha256_file(pdf_path)

        write_txt_companion(txt_path, spec["title"], pages)
        payload = {
            "id": spec["id"],
            "champ": spec["champ"],
            "year": spec["year"],
            "version": spec["version"],
            "isOfficial": spec["isOfficial"],
            "title": spec["title"],
            "shortTitle": spec["shortTitle"],
            "originalName": spec["originalName"],
            "sourceFile": f"data/input/Guides-Methodologiques/{spec['relPath']}",
            "pageCount": len(pages),
            "wordCount": word_count,
            "sizeBytes": size_bytes,
            "sha256": sha,
            "sections": sections,
            "pages": [{"page": i + 1, "text": p} for i, p in enumerate(pages)],
        }
        with open(json_path, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)

        rel_base = os.path.splitext(spec["relPath"])[0]
        meta = {
            "id": spec["id"],
            "champ": spec["champ"],
            "year": spec["year"],
            "version": spec["version"],
            "isOfficial": spec["isOfficial"],
            "title": spec["title"],
            "shortTitle": spec["shortTitle"],
            "originalName": spec["originalName"],
            "sourceFile": f"data/input/Guides-Methodologiques/{spec['relPath']}",
            "txtFile": f"data/input/Guides-Methodologiques/{rel_base}.txt",
            "jsonFile": f"data/input/Guides-Methodologiques/{rel_base}.json",
            "latestStem": spec["latestStem"],
            "pageCount": len(pages),
            "wordCount": word_count,
            "sizeBytes": size_bytes,
            "sha256": sha,
            "sectionCount": len(sections),
            "sections": sections,
        }
        docs_meta.append(meta)
        pages_by_id[spec["id"]] = pages

        if spec["latestStem"]:
            for ext in (".pdf", ".txt", ".json"):
                src = stem_path + ext
                dst = os.path.join(LATEST_DIR, spec["latestStem"] + ext)
                shutil.copy2(src, dst)
            manifest_entries.append(
                {
                    "stem": spec["latestStem"],
                    "champ": spec["champ"],
                    "year": spec["year"],
                    "version": spec["version"],
                    "isOfficial": spec["isOfficial"],
                    "sourceFile": meta["sourceFile"],
                    "sha256": sha,
                    "pageCount": len(pages),
                }
            )
        print(f"  -> {len(pages)} p., {word_count} mots, {len(sections)} sections")

    # Diffs par transition
    meta_by_id = {d["id"]: d for d in docs_meta}
    transitions_out: list[dict[str, Any]] = []
    for tr in TRANSITIONS:
        print(f"Diff {tr['label']}...")
        diff_res = compute_transition_diff(
            tr,
            meta_by_id[tr["fromDocId"]],
            meta_by_id[tr["toDocId"]],
            pages_by_id[tr["fromDocId"]],
            pages_by_id[tr["toDocId"]],
        )
        transitions_out.append(diff_res)
        st = diff_res["stats"]
        print(f"  -> +{st['added']} / ~{st['modified']} / -{st['removed']} sections")

    manifest = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "directory": "data/input/Guides-Methodologiques",
        "latest": manifest_entries,
    }
    with open(os.path.join(LATEST_DIR, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    overview = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "directory": "data/input/Guides-Methodologiques",
        "coverageNote": "Regroupe les 9 guides méthodologiques PMSI classés par champ (SMR 2025–2027, MCO 2026–2027, HAD 2027) avec compagnons UTF-8 (.txt/.json), sommaires extraits et comparatifs par section entre versions.",
        "documents": docs_meta,
        "transitions": transitions_out,
        "stats": {
            "totalDocuments": len(docs_meta),
            "totalPages": sum(d["pageCount"] for d in docs_meta),
            "totalWords": sum(d["wordCount"] for d in docs_meta),
            "byChamp": {
                champ: {
                    "documents": sum(1 for d in docs_meta if d["champ"] == champ),
                    "pages": sum(d["pageCount"] for d in docs_meta if d["champ"] == champ),
                    "words": sum(d["wordCount"] for d in docs_meta if d["champ"] == champ),
                }
                for champ in ("SMR", "MCO", "HAD")
            },
        },
    }
    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(overview, f, ensure_ascii=False, indent=2)

    # README.md
    readme_lines = [
        "# Guides méthodologiques PMSI",
        "",
        "Classement des guides méthodologiques par champ et par année, avec compagnons ouverts (`.txt` UTF-8 paginé et `.json` structuré) générés par `scripts/build_guides_methodo_companions.py`.",
        "",
        "| Champ | Année | Version | Pages | Mots | Fichier archivé | Origine |",
        "|---|---|---|---:|---:|---|---|",
    ]
    for d in docs_meta:
        readme_lines.append(
            f"| {d['champ']} | {d['year']} | {d['version']} | {d['pageCount']} | {d['wordCount']} | `{d['sourceFile']}` | `{d['originalName']}` |"
        )
    readme_lines.extend(
        [
            "",
            "## Alias `latest/`",
            "",
            "- `guide_methodo_smr.{pdf,txt,json}` → SMR 2027 provisoire V1",
            "- `guide_methodo_smr_definitif.{pdf,txt,json}` → SMR 2026 Annexe III JO",
            "- `guide_methodo_mco.{pdf,txt,json}` → MCO 2027 provisoire",
            "- `guide_methodo_mco_definitif.{pdf,txt,json}` → MCO 2026 BO définitif",
            "- `guide_methodo_had.{pdf,txt,json}` → HAD 2027 provisoire V2",
            "",
            "Les fichiers non méthodologiques (`sprh2335342a_annexe_iv_*_25_1.pdf`, `SPRH2335342A_Annexe V_26..pdf`, `AFSH1638462A_Annexe II_26.pdf`, `2025.14.sante_.pdf`) sont conservés séparément dans `data/input/`.",
            "",
        ]
    )
    with open(os.path.join(GUIDES_DIR, "README.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(readme_lines))

    print(f"OK -> {OUT_JSON} ({os.path.getsize(OUT_JSON) / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
