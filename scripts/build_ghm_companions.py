#!/usr/bin/env python3
"""
Génère les versions compagnon ouvertes (.txt UTF-8 et .json structuré) des
3 volumes du Manuel des GHM (MCO 2026) et de leurs tables associées
(ListeRacinesGHM, ListeDiags, ListeActes, liste_CMA2026) rangés dans
data/input/GHM/2026/, met à jour latest/ (manifest.json + README.md), et
produit les index exploités par l'onglet GHM :
  - data/generated/ghm_overview.json (compact : catalogue, 27 CMD, 674 racines, sommaires, stats CMA/listes)
  - data/generated/ghm_diags.json    (33 917 liens listes D-* <-> CIM-10)
  - data/generated/ghm_actes.json    (22 170 liens listes A-* <-> CCAM)
  - data/generated/ghm_cma.json      (4 808 codes CMA niveaux 2/3/4)

Réutilise le parseur PDF 1.7 pur Python de scripts/build_notices_companions.py
(zéro dépendance externe).
"""

from __future__ import annotations

import csv
import hashlib
import json
import re
import shutil
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT = SCRIPT_DIR.parent
sys.path.insert(0, str(SCRIPT_DIR))

from build_notices_companions import extract_pdf_pages  # noqa: E402

GHM_DIR = ROOT / "data" / "input" / "GHM"
YEAR_DIR = GHM_DIR / "2026"
LATEST_DIR = GHM_DIR / "latest"
OUT_DIR = ROOT / "data" / "generated"

CATALOG: list[dict[str, Any]] = [
    {
        "id": "ghm-2026-vol1",
        "year": "2026",
        "volume": 1,
        "title": "Manuel des GHM 2026 — Volume 1 : Présentation et annexes générales",
        "shortTitle": "Vol. 1 — Présentation & annexes",
        "relPath": "2026/ghm_2026_vol1_presentation_annexes.pdf",
        "originalName": "Volume_1.pdf",
        "statusLabel": "Version 2026 · 1er janv. 2026",
        "latestStem": "ghm_vol1",
    },
    {
        "id": "ghm-2026-vol2",
        "year": "2026",
        "volume": 2,
        "title": "Manuel des GHM 2026 — Volume 2 : Description détaillée par CMD et GHM",
        "shortTitle": "Vol. 2 — CMD & GHM",
        "relPath": "2026/ghm_2026_vol2_cmd_ghm.pdf",
        "originalName": "Volume_2.pdf",
        "statusLabel": "Version 2026 · 1er janv. 2026",
        "latestStem": "ghm_vol2",
    },
    {
        "id": "ghm-2026-vol3",
        "year": "2026",
        "volume": 3,
        "title": "Manuel des GHM 2026 — Volume 3 : Arbre de décision",
        "shortTitle": "Vol. 3 — Arbre de décision",
        "relPath": "2026/ghm_2026_vol3_arbre_decision.pdf",
        "originalName": "Volume_3.pdf",
        "statusLabel": "Version 2026 · 1er janv. 2026",
        "latestStem": "ghm_vol3",
    },
]

# Libellés officiels des 27 CMD MCO 2026 (d'après le sommaire du Volume 2)
CMD_LABELS: dict[str, str] = {
    "01": "Affections du système nerveux",
    "02": "Affections de l’œil",
    "03": "Affections des oreilles, du nez, de la gorge, de la bouche et des dents",
    "04": "Affections de l’appareil respiratoire",
    "05": "Affections de l’appareil circulatoire",
    "06": "Affections du tube digestif",
    "07": "Affections du système hépatobiliaire et du pancréas",
    "08": "Affections et traumatismes de l’appareil musculosquelettique et du tissu conjonctif",
    "09": "Affections de la peau, des tissus sous-cutanés et des seins",
    "10": "Affections endocriniennes, métaboliques et nutritionnelles",
    "11": "Affections du rein et des voies urinaires",
    "12": "Affections de l’appareil génital masculin",
    "13": "Affections de l’appareil génital féminin",
    "14": "Grossesses pathologiques, accouchements et affections du post-partum",
    "15": "Nouveau-nés, prématurés et affections de la période périnatale",
    "16": "Affections du sang et des organes hématopoïétiques",
    "17": "Affections myéloprolifératives et tumeurs de siège imprécis ou diffus",
    "18": "Maladies infectieuses et parasitaires",
    "19": "Maladies et troubles mentaux",
    "20": "Troubles mentaux organiques liés à l’absorption de drogues ou induits par celles-ci",
    "21": "Traumatismes, allergies et empoisonnements",
    "22": "Brûlures",
    "23": "Facteurs influant sur l’état de santé et autres motifs de recours aux services de santé",
    "25": "Maladies dues à une infection par le VIH",
    "26": "Traumatismes multiples graves",
    "27": "Transplantations d’organes",
    "28": "Séances",
}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def norm_ws(s: str) -> str:
    return re.sub(r"\s+", " ", s.replace("\xa0", " ")).strip()


def clean_pdf_title(s: str) -> str:
    s = norm_ws(s)
    s = s.replace("fr-FR", "")
    s = re.sub(r"\s*([’'])\s*", r"\1", s)
    s = re.sub(r"\bV\s*20\s*(\d)\s*(\d)\b", r"V20\1\2", s, flags=re.I)
    s = re.sub(r"([.…]){3,}", " ", s)
    for bad, good in (
        ("Affec tions", "Affections"),
        ("Catég orie", "Catégorie"),
        ("V OLUME", "VOLUME"),
        ("C MD", "CMD"),
    ):
        s = s.replace(bad, good)
    return norm_ws(s)


def read_csv_cp1252(path: Path) -> list[list[str]]:
    raw = path.read_bytes()
    for enc in ("cp1252", "utf-8-sig", "latin-1"):
        try:
            txt = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    else:
        txt = raw.decode("latin-1", errors="replace")
    reader = csv.reader(txt.splitlines(), delimiter=";")
    next(reader, None)  # skip header
    return [[cell.strip() for cell in row] for row in reader if row and any(c.strip() for c in row)]


def extract_vol1_sections(pages: list[str]) -> list[dict[str, Any]]:
    """Extrait les chapitres et annexes du Volume 1 (Présentation & annexes générales)."""
    sections: list[dict[str, Any]] = []
    seen: set[str] = set()
    for idx, text in enumerate(pages):
        if idx < 12:  # couverture + sommaires
            continue
        lines = [norm_ws(x) for x in text.splitlines() if norm_ws(x)]
        if not lines:
            continue
        head = " ".join(lines[:6])
        m_an = re.match(r"^(ANNEXE\s+(\d+)\b\s*[:\-–—]?\s*.{0,95})", head, re.I)
        if m_an and len(head) < 400:
            code = f"Annexe {m_an.group(2)}"
            if code not in seen:
                seen.add(code)
                title = clean_pdf_title(m_an.group(1))
                sections.append({"page": idx + 1, "kind": "annexe", "code": code, "title": title[:110]})
                continue
        for ln in lines[:5]:
            if re.search(r"\.{4,}", ln):
                continue
            m_ch = re.match(r"^(\d{1,2})\.\s+([A-ZÀ-Ÿ][A-ZÀ-Ÿ0-9\s’'’\-–—(),/]{4,90})$", ln)
            if m_ch:
                num = m_ch.group(1)
                if int(num) <= 22 and f"ch-{num}" not in seen:
                    seen.add(f"ch-{num}")
                    sections.append({
                        "page": idx + 1,
                        "kind": "chapter",
                        "code": num,
                        "title": f"{num}. {clean_pdf_title(m_ch.group(2))}",
                    })
                    break
    # Compléter depuis le sommaire des annexes (si la page de titre utilise un gabarit particulier)
    toc_blob = " ".join(pages[2:11])
    for m in re.finditer(r"Annexe\s+(\d+)\s*[-–—:]?\s*([^.…\n]{4,80}?)\s*[.…]{3,}\s*(\d{1,3})", toc_blob, re.I):
        code = f"Annexe {m.group(1)}"
        if code not in seen:
            seen.add(code)
            pnum = int(m.group(3))
            sections.append({
                "page": min(len(pages), pnum + 12),
                "kind": "annexe",
                "code": code,
                "title": f"{code} — {clean_pdf_title(m.group(2))}",
            })
    sections.sort(key=lambda x: x["page"])
    return sections


def extract_vol2_index(pages: list[str], known_racines: set[str]) -> tuple[list[dict[str, Any]], dict[str, int], dict[str, int]]:
    """Détecte les pages de début des 27 CMD et des 674 racines GHM dans le Volume 2."""
    cmd_pages: dict[str, int] = {}
    racine_pages: dict[str, int] = {}
    sections: list[dict[str, Any]] = []

    for idx, text in enumerate(pages):
        if idx < 4:
            continue
        lines = [norm_ws(x) for x in text.splitlines() if norm_ws(x)]
        if not lines:
            continue
        head = " ".join(lines[:10])
        # Détecte page d'ouverture de CMD (ex: "Catégorie majeure de diagnostic 01" ou "CMD 01")
        m_cmd = re.search(
            r"\b(?:Cat[ée]gorie\s+majeure(?:\s+de\s+diagnostic)?|CMD)\s*n?°?\s*(\d{2})\b",
            head,
            re.I,
        )
        if m_cmd:
            cc = m_cmd.group(1)
            if cc in CMD_LABELS and cc not in cmd_pages:
                # Éviter le sommaire p.4-5 et les lignes de renvoi dans un autre chapitre
                if idx >= 6 and len(" ".join(lines)) < 2500:
                    cmd_pages[cc] = idx + 1
                    sections.append({
                        "page": idx + 1,
                        "kind": "cmd",
                        "code": f"CMD {cc}",
                        "cmd": cc,
                        "title": f"CMD {cc} — {CMD_LABELS[cc]}",
                    })
        # Détecte première occurrence d'une racine GHM en tête de ligne/section
        for ln in lines[:12]:
            m_r = re.match(r"^(\d{2}[CKMZ]\d{2})\b", ln)
            if m_r:
                rc = m_r.group(1)
                if rc in known_racines and rc not in racine_pages:
                    racine_pages[rc] = idx + 1
                    if idx >= 6:
                        sections.append({
                            "page": idx + 1,
                            "kind": "racine",
                            "code": rc,
                            "cmd": rc[:2],
                            "title": f"{rc} — {clean_pdf_title(ln[len(rc):])[:90]}" if len(ln) > 6 else rc,
                        })
                    break
    sections.sort(key=lambda x: x["page"])
    # Pour la navigation légère dans Vol. 2, on expose les CMD en premier
    cmd_only = [s for s in sections if s["kind"] == "cmd"]
    return (cmd_only if cmd_only else sections), cmd_pages, racine_pages


def extract_vol3_index(pages: list[str]) -> tuple[list[dict[str, Any]], dict[str, int]]:
    """Extrait les sections principales et pages CMD du Volume 3 (Arbre de décision)."""
    sections: list[dict[str, Any]] = []
    cmd_pages: dict[str, int] = {}
    seen: set[str] = set()
    for idx, text in enumerate(pages):
        if idx < 4:
            continue
        lines = [norm_ws(x) for x in text.splitlines() if norm_ws(x)]
        head = " ".join(lines[:10])
        m_cmd = re.search(r"\bCMD\s*(\d{2})\b", head)
        if m_cmd:
            cc = m_cmd.group(1)
            if cc in CMD_LABELS and cc not in cmd_pages:
                cmd_pages[cc] = idx + 1
                sections.append({
                    "page": idx + 1,
                    "kind": "cmd",
                    "code": f"CMD {cc}",
                    "cmd": cc,
                    "title": f"CMD {cc} — {CMD_LABELS[cc]}",
                })
                seen.add(f"cmd-{cc}")
                continue
        if idx <= 12:
            for ln in lines[:4]:
                if re.search(r"\.{3,}", ln):
                    continue
                if re.match(r"^(Présentation|Généralités|Arbre|CM\s*90|Erreur)", ln, re.I) and len(ln) < 85:
                    key = ln[:30].lower()
                    if key not in seen:
                        seen.add(key)
                        sections.append({"page": idx + 1, "kind": "chapter", "code": "", "title": clean_pdf_title(ln)})
                        break
    sections.sort(key=lambda x: x["page"])
    return sections, cmd_pages


def write_pdf_companions(
    entry: dict[str, Any],
    pages: list[str],
    sections: list[dict[str, Any]],
    sha: str,
    size_bytes: int,
) -> dict[str, Any]:
    src = GHM_DIR / entry["relPath"]
    json_path = src.with_suffix(".json")
    txt_path = src.with_suffix(".txt")
    word_count = sum(len(p.split()) for p in pages)

    payload = {
        "id": entry["id"],
        "year": entry["year"],
        "volume": entry["volume"],
        "title": entry["title"],
        "shortTitle": entry["shortTitle"],
        "statusLabel": entry["statusLabel"],
        "originalName": entry["originalName"],
        "sourceFile": f"data/input/GHM/{entry['relPath']}",
        "sha256": sha,
        "sizeBytes": size_bytes,
        "pageCount": len(pages),
        "wordCount": word_count,
        "sections": sections,
        "pages": [{"page": i + 1, "text": pg} for i, pg in enumerate(pages)],
    }
    json_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")

    chunks = [
        f"# {entry['title']}",
        f"# Source : data/input/GHM/{entry['relPath']} (origine : {entry['originalName']})",
        f"# Pages : {len(pages)} | Mots : {word_count}",
        "",
    ]
    for i, pg in enumerate(pages):
        chunks.append(f"===== PAGE {i + 1} =====")
        chunks.append(pg.strip())
        chunks.append("")
    txt_path.write_text("\n".join(chunks), encoding="utf-8")

    stem = entry["latestStem"]
    shutil.copy2(json_path, LATEST_DIR / f"{stem}.json")
    shutil.copy2(txt_path, LATEST_DIR / f"{stem}.txt")

    return {
        "id": entry["id"],
        "year": entry["year"],
        "volume": entry["volume"],
        "title": entry["title"],
        "shortTitle": entry["shortTitle"],
        "statusLabel": entry["statusLabel"],
        "originalName": entry["originalName"],
        "sourceFile": f"data/input/GHM/{entry['relPath']}",
        "jsonFile": str(json_path.relative_to(ROOT)),
        "txtFile": str(txt_path.relative_to(ROOT)),
        "latestStem": stem,
        "pageCount": len(pages),
        "wordCount": word_count,
        "sizeBytes": size_bytes,
        "sha256": sha[:12],
        "sectionCount": len(sections),
        "sections": sections,
    }


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    LATEST_DIR.mkdir(parents=True, exist_ok=True)

    # 1) Tables CSV structurées
    print("Parsing structured GHM 2026 CSV tables ...")
    racines_raw = read_csv_cp1252(YEAR_DIR / "volume2cmd2026" / "ListeRacinesGHM.csv")
    diags_raw = read_csv_cp1252(YEAR_DIR / "volume2cmd2026" / "ListeDiags.csv")
    actes_raw = read_csv_cp1252(YEAR_DIR / "volume2cmd2026" / "ListeActes.csv")
    cma_raw = read_csv_cp1252(YEAR_DIR / "liste_cma_2026.csv")

    racines: list[dict[str, Any]] = []
    known_racines: set[str] = set()
    for row in racines_raw:
        if len(row) < 3:
            continue
        cmd, code, label = row[0].zfill(2), row[1].upper(), norm_ws(row[2])
        known_racines.add(code)
        rtype = code[2] if len(code) >= 3 and code[2] in "CKMZ" else "Z"
        racines.append({"cmd": cmd, "code": code, "type": rtype, "label": label, "vol2Page": 0})

    diags: list[dict[str, str]] = []
    diag_lists_by_cmd: Counter[str] = Counter()
    diag_list_ids: set[str] = set()
    diag_codes_unique: set[str] = set()
    for row in diags_raw:
        if len(row) < 5:
            continue
        cmd, lid, llabel, code, clabel = row[0].zfill(2), row[1], norm_ws(row[2]), row[3], norm_ws(row[4])
        diags.append({"cmd": cmd, "list": lid, "listLabel": llabel, "code": code, "label": clabel})
        diag_lists_by_cmd[cmd] += 1
        diag_list_ids.add(lid)
        diag_codes_unique.add(code)

    actes: list[dict[str, str]] = []
    acte_lists_by_cmd: Counter[str] = Counter()
    acte_list_ids: set[str] = set()
    acte_codes_unique: set[str] = set()
    for row in actes_raw:
        if len(row) < 5:
            continue
        cmd, lid, llabel, code, clabel = row[0].zfill(2), row[1], norm_ws(row[2]), row[3], norm_ws(row[4])
        actes.append({"cmd": cmd, "list": lid, "listLabel": llabel, "code": code, "label": clabel})
        acte_lists_by_cmd[cmd] += 1
        acte_list_ids.add(lid)
        acte_codes_unique.add(code)

    cma_list: list[dict[str, Any]] = []
    cma_levels: Counter[str] = Counter()
    for row in cma_raw:
        if len(row) < 3:
            continue
        code, niv, label = row[0].upper(), row[1], norm_ws(row[2])
        if niv not in ("2", "3", "4"):
            continue
        cma_list.append({"code": code, "level": int(niv), "label": label})
        cma_levels[niv] += 1

    print(
        f"  racines={len(racines)}  diags={len(diags)} ({len(diag_list_ids)} lists, {len(diag_codes_unique)} codes)  "
        f"actes={len(actes)} ({len(acte_list_ids)} lists, {len(acte_codes_unique)} codes)  cma={len(cma_list)}"
    )

    # 2) Extraction des 3 volumes PDF
    print(f"Processing {len(CATALOG)} GHM 2026 PDFs in {GHM_DIR} ...")
    docs_out: list[dict[str, Any]] = []
    manifest_files: list[dict[str, Any]] = []
    vol2_cmd_pages: dict[str, int] = {}
    vol2_racine_pages: dict[str, int] = {}
    vol3_cmd_pages: dict[str, int] = {}

    for entry in CATALOG:
        src = GHM_DIR / entry["relPath"]
        sha = sha256_file(src)
        size_bytes = src.stat().st_size
        pages = extract_pdf_pages(str(src))
        if entry["volume"] == 1:
            sections = extract_vol1_sections(pages)
        elif entry["volume"] == 2:
            sections, vol2_cmd_pages, vol2_racine_pages = extract_vol2_index(pages, known_racines)
        else:
            sections, vol3_cmd_pages = extract_vol3_index(pages)

        doc_meta = write_pdf_companions(entry, pages, sections, sha, size_bytes)
        docs_out.append(doc_meta)
        stem = entry["latestStem"]
        manifest_files.append({
            "latestFile": f"{stem}.pdf",
            "companions": [f"{stem}.json", f"{stem}.txt"],
            "fromSource": f"data/input/GHM/{entry['relPath']}",
            "year": entry["year"],
            "volume": entry["volume"],
            "sha256": sha,
        })
        print(
            f"  OK {entry['id']:15s}  pages={doc_meta['pageCount']:4d}  "
            f"words={doc_meta['wordCount']:7d}  sections={len(sections):3d}"
        )

    # Rattacher les numéros de pages Vol. 2 aux racines
    for r in racines:
        r["vol2Page"] = vol2_racine_pages.get(r["code"], vol2_cmd_pages.get(r["cmd"], 0))

    # Résumé par CMD
    racines_by_cmd: Counter[str] = Counter(r["cmd"] for r in racines)
    type_counts: Counter[str] = Counter(r["type"] for r in racines)
    cmds_out: list[dict[str, Any]] = []
    for cc in sorted(CMD_LABELS.keys()):
        cmds_out.append({
            "code": cc,
            "label": CMD_LABELS[cc],
            "racineCount": racines_by_cmd.get(cc, 0),
            "diagRows": diag_lists_by_cmd.get(cc, 0),
            "acteRows": acte_lists_by_cmd.get(cc, 0),
            "vol2Page": vol2_cmd_pages.get(cc, 0),
            "vol3Page": vol3_cmd_pages.get(cc, 0),
        })

    # 3) Écriture des JSON ouverts
    (OUT_DIR / "ghm_diags.json").write_text(json.dumps(diags, ensure_ascii=False), encoding="utf-8")
    (OUT_DIR / "ghm_actes.json").write_text(json.dumps(actes, ensure_ascii=False), encoding="utf-8")
    (OUT_DIR / "ghm_cma.json").write_text(json.dumps(cma_list, ensure_ascii=False), encoding="utf-8")

    shutil.copy2(OUT_DIR / "ghm_diags.json", LATEST_DIR / "ghm_diags.json")
    shutil.copy2(OUT_DIR / "ghm_actes.json", LATEST_DIR / "ghm_actes.json")
    shutil.copy2(OUT_DIR / "ghm_cma.json", LATEST_DIR / "ghm_cma.json")

    racines_json_path = YEAR_DIR / "ghm_racines_2026.json"
    racines_json_path.write_text(json.dumps(racines, ensure_ascii=False, indent=2), encoding="utf-8")
    shutil.copy2(racines_json_path, LATEST_DIR / "ghm_racines.json")

    # Sources CSV référencées dans le catalogue UI
    csv_sources = [
        {
            "label": "Liste des racines GHM (27 CMD)",
            "file": "data/input/GHM/2026/volume2cmd2026/ListeRacinesGHM.csv",
            "companion": "data/input/GHM/latest/ghm_racines.json",
            "rows": len(racines),
        },
        {
            "label": "Listes de diagnostics (D-*)",
            "file": "data/input/GHM/2026/volume2cmd2026/ListeDiags.csv",
            "companion": "data/generated/ghm_diags.json",
            "rows": len(diags),
        },
        {
            "label": "Listes d’actes CCAM (A-*)",
            "file": "data/input/GHM/2026/volume2cmd2026/ListeActes.csv",
            "companion": "data/generated/ghm_actes.json",
            "rows": len(actes),
        },
        {
            "label": "Liste des CMA MCO 2026 (niv. 2–4)",
            "file": "data/input/GHM/2026/liste_cma_2026.csv",
            "companion": "data/generated/ghm_cma.json",
            "rows": len(cma_list),
        },
    ]

    overview = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "version": "2026",
        "sourceDir": "data/input/GHM",
        "coverageNote": (
            "Regroupe les 3 volumes officiels du Manuel des GHM MCO 2026 (mise à jour au 1er janvier 2026), "
            "les tables structurées du Volume 2 (27 CMD, 674 racines, listes de diagnostics et d’actes CCAM) "
            "ainsi que la liste des 4 808 CMA MCO 2026."
        ),
        "stats": {
            "cmdCount": len(cmds_out),
            "racineCount": len(racines),
            "racineTypes": {
                "M": type_counts.get("M", 0),
                "C": type_counts.get("C", 0),
                "K": type_counts.get("K", 0),
                "Z": type_counts.get("Z", 0),
            },
            "diagListCount": len(diag_list_ids),
            "diagRowCount": len(diags),
            "diagCodeCount": len(diag_codes_unique),
            "acteListCount": len(acte_list_ids),
            "acteRowCount": len(actes),
            "acteCodeCount": len(acte_codes_unique),
            "cmaCount": len(cma_list),
            "cmaLevels": {
                "2": cma_levels.get("2", 0),
                "3": cma_levels.get("3", 0),
                "4": cma_levels.get("4", 0),
            },
            "totalPages": sum(d["pageCount"] for d in docs_out),
            "totalWords": sum(d["wordCount"] for d in docs_out),
        },
        "documents": docs_out,
        "csvSources": csv_sources,
        "cmds": cmds_out,
        "racines": racines,
    }

    overview_path = OUT_DIR / "ghm_overview.json"
    overview_path.write_text(json.dumps(overview, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {overview_path} ({overview_path.stat().st_size / 1024:.1f} KB)")

    (LATEST_DIR / "manifest.json").write_text(
        json.dumps(
            {
                "generatedAt": overview["generatedAt"],
                "description": "Copies de référence du Manuel des GHM MCO 2026 (Vol. 1–3) et de ses tables CSV/JSON structurées.",
                "files": manifest_files,
                "tables": csv_sources,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    readme = [
        "# Manuel des Groupes Homogènes de Malades (GHM MCO 2026)",
        "",
        "Ce dossier regroupe les 3 volumes officiels du **Manuel des GHM MCO 2026**, leurs versions compagnon ouvertes (`.txt` UTF-8 paginé et `.json` structuré), les 27 dossiers `CMD_*` / CSV associés du Volume 2 (`volume2cmd2026/`) ainsi que la liste des CMA MCO 2026 (`liste_cma_2026.csv`).",
        "",
        "## Organisation",
        "",
        "- `2026/` : PDF renommés (`ghm_2026_vol{1,2,3}_*.pdf`), compagnons `.txt`/`.json`, `volume2cmd2026/` et `liste_cma_2026.csv`.",
        "- `latest/` : copies uniques de référence (`ghm_vol{1,2,3}.*`, `ghm_racines.json`, `ghm_diags.json`, `ghm_actes.json`, `ghm_cma.json`, `manifest.json`).",
        "",
        "## Volumes PDF",
        "",
        "| Vol. | Titre | Pages | Mots | Fichier | Nom d'origine |",
        "|---:|---|---:|---:|---|---|",
    ]
    for d in docs_out:
        readme.append(
            f"| {d['volume']} | {d['shortTitle']} | {d['pageCount']} | {d['wordCount']} | `{d['sourceFile']}` | `{d['originalName']}` |"
        )
    readme.extend([
        "",
        "## Tables structurées (UTF-8 / JSON)",
        "",
        f"- **674 racines GHM** réparties sur **27 CMD** (`M`: {type_counts.get('M', 0)}, `C`: {type_counts.get('C', 0)}, `K`: {type_counts.get('K', 0)}, `Z`: {type_counts.get('Z', 0)})",
        f"- **{len(diags)} liens diagnostics** ({len(diag_list_ids)} listes `D-*`, {len(diag_codes_unique)} codes CIM-10 uniques)",
        f"- **{len(actes)} liens actes CCAM** ({len(acte_list_ids)} listes `A-*`, {len(acte_codes_unique)} actes uniques)",
        f"- **{len(cma_list)} codes CMA MCO 2026** (niv. 2 : {cma_levels.get('2', 0)}, niv. 3 : {cma_levels.get('3', 0)}, niv. 4 : {cma_levels.get('4', 0)})",
        "",
        "## Régénération",
        "",
        "```bash",
        "python3 scripts/build_ghm_companions.py",
        "```",
        "",
    ])
    (GHM_DIR / "README.md").write_text("\n".join(readme), encoding="utf-8")
    print("Wrote latest/manifest.json and README.md")


if __name__ == "__main__":
    main()
