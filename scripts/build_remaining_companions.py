#!/usr/bin/env python3
"""
Classe et génère les versions compagnon ouvertes (.txt UTF-8 / .json) pour :
- Les fichiers encore à la racine de data/input/ :
    - CIM-10/2025/cim10_fr_2025_pmsi_bo.pdf (+ .txt)
    - CSARR-CSAR/2026/csarr_2026_bo_annexe_v.pdf (+ .txt)
    - MG-GME/2025/mg_gme_2025_vol{1,2,3}_bo.pdf (+ .txt)
    - CCAM/2026/* (+ .txt / .json + latest/ + README.md)
    - Referentiels/2026/codepost_2026.xlsx (+ .json)
    - Referentiels/2027/ghpc_2027.xlsx (+ .json)
- Le dossier data/input/fichiers_associes_provisoire_050126/ (11 fichiers) :
    -> MG-GME/2026/fichiers_associes/ (+ compagnons .json / .txt UTF-8)
    -> MG-GME/latest/fichiers_associes/ (copie active utilisée par build_pmsi_extras.py)

Utilise pdftotext (Poppler) s'il est disponible pour une extraction rapide des gros PDF BO
(> 500 pages), avec fallback sur le parseur PDF pur Python de build_notices_companions.py.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT = SCRIPT_DIR.parent
INPUT_DIR = ROOT / "data" / "input"

sys.path.insert(0, str(SCRIPT_DIR))
from build_notices_companions import extract_pdf_pages  # noqa: E402

NS_MAIN = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
NS_REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
COL_RE = re.compile(r"^([A-Z]+)")

PDF_MOVES: list[tuple[str, str, str]] = [
    ("2025.14.sante_.pdf", "CIM-10/2025/cim10_fr_2025_pmsi_bo.pdf", "BO Santé n°14 (27/06/2025) — CIM-10 FR PMSI Vol. 1"),
    ("SPRH2335342A_Annexe V_26..pdf", "CSARR-CSAR/2026/csarr_2026_bo_annexe_v.pdf", "Annexe V JO — CSARR 2026 (version BO)"),
    ("sprh2335342a_annexe_iv_1_25_1.pdf", "MG-GME/2025/mg_gme_2025_vol1_bo.pdf", "Annexe IV JO — Manuel des GME 2025 Vol. 1"),
    ("sprh2335342a_annexe_iv_2_25_1.pdf", "MG-GME/2025/mg_gme_2025_vol2_bo.pdf", "Annexe IV JO — Manuel des GME 2025 Vol. 2"),
    ("sprh2335342a_annexe_iv_3_25_1.pdf", "MG-GME/2025/mg_gme_2025_vol3_bo.pdf", "Annexe IV JO — Manuel des GME 2025 Vol. 3"),
    ("AFSH1638462A_Annexe II_26.pdf", "CCAM/2026/ccam_2026_descriptive_bo_annexe_ii.pdf", "Annexe II JO — CCAM descriptive à usage PMSI 2026"),
    ("Actualisation CCAM descriptive à usage PMSI_V3_2026.pdf", "CCAM/2026/ccam_2026_v3_actualisation.pdf", "Note d'actualisation CCAM descriptive V3 2026"),
    ("ccam_desc_nx_V2.pdf", "CCAM/2026/ccam_2026_format_v2.pdf", "Spécification format CCAM descriptive V2"),
]

XLSX_MOVES: list[tuple[str, str, str]] = [
    ("Liste_analytique_CCAM_descriptive_à_usage_PMSI_2026_V3.xlsx", "CCAM/2026/ccam_2026_v3_liste_analytique.xlsx", "Liste analytique CCAM descriptive V3 2026"),
    ("Fichier_Complementaire__CCAM_descriptive_à_usage_PMSI_2026_V3.xlsx", "CCAM/2026/ccam_2026_v3_fichier_complementaire.xlsx", "Fichier complémentaire CCAM descriptive V3 2026"),
    ("codepost2026.xlsx", "Referentiels/2026/codepost_2026.xlsx", "Codes postaux / géographiques PMSI 2026"),
    ("ghpc_2027.xlsx", "Referentiels/2027/ghpc_2027.xlsx", "Référentiel GHPC 2027 (HAD)"),
]

OLD_ASSOC_DIR = INPUT_DIR / "fichiers_associes_provisoire_050126"
NEW_ASSOC_DIR = INPUT_DIR / "MG-GME" / "2026" / "fichiers_associes"
LATEST_ASSOC_DIR = INPUT_DIR / "MG-GME" / "latest" / "fichiers_associes"


def move_if_needed(src: Path, dst: Path) -> Path:
    dst.parent.mkdir(parents=True, exist_ok=True)
    if src.exists():
        if dst.exists():
            dst.unlink()
        shutil.move(str(src), str(dst))
        print(f"  [MOVE] {src.relative_to(ROOT)} -> {dst.relative_to(ROOT)}")
    return dst


def extract_pdf_to_txt(pdf_path: Path, txt_path: Path) -> None:
    if not pdf_path.exists():
        return
    if shutil.which("pdftotext"):
        proc = subprocess.run(
            ["pdftotext", "-layout", "-enc", "UTF-8", str(pdf_path), str(txt_path)],
            capture_output=True,
            text=True,
        )
        if proc.returncode == 0 and txt_path.exists() and txt_path.stat().st_size > 0:
            kb = txt_path.stat().st_size / 1024
            print(f"  [TXT ] {txt_path.relative_to(ROOT)} ({kb:.1f} KB, pdftotext)")
            return
    pages = extract_pdf_pages(pdf_path)
    text = "\n\n".join(f"===== PAGE {i + 1} =====\n{p}" for i, p in enumerate(pages))
    txt_path.write_text(text, encoding="utf-8")
    kb = txt_path.stat().st_size / 1024
    print(f"  [TXT ] {txt_path.relative_to(ROOT)} ({kb:.1f} KB, python-pdf)")


def read_xlsx_to_json(xlsx_path: Path, json_path: Path, max_rows_per_sheet: int = 200000) -> dict[str, Any]:
    with zipfile.ZipFile(xlsx_path, "r") as zf:
        shared: list[str] = []
        if "xl/sharedStrings.xml" in zf.namelist():
            sst = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in sst.findall(f"{NS_MAIN}si"):
                shared.append("".join(t.text or "" for t in si.iter(f"{NS_MAIN}t")))
        rels_root = ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
        rel_map = {rel.attrib["Id"]: rel.attrib["Target"].lstrip("/") for rel in rels_root}
        wb_root = ET.fromstring(zf.read("xl/workbook.xml"))

        sheets_out: dict[str, Any] = {}
        summary: list[dict[str, Any]] = []
        for sh in wb_root.iter(f"{NS_MAIN}sheet"):
            name = sh.attrib.get("name", "Sheet")
            rid = sh.attrib[f"{NS_REL}id"]
            target = rel_map[rid]
            if not target.startswith("xl/"):
                target = "xl/" + target
            rows: list[list[str]] = []
            row_count = 0
            truncated = False
            with zf.open(target) as stream:
                for _, elem in ET.iterparse(stream, events=("end",)):
                    if elem.tag != f"{NS_MAIN}row":
                        continue
                    row_map: dict[int, str] = {}
                    for c in elem.findall(f"{NS_MAIN}c"):
                        m = COL_RE.match(c.attrib.get("r", ""))
                        if not m:
                            continue
                        col_idx = 0
                        for ch in m.group(1):
                            col_idx = col_idx * 26 + (ord(ch) - 64)
                        col_idx -= 1
                        t = c.attrib.get("t")
                        v = c.find(f"{NS_MAIN}v")
                        val = ""
                        if t == "s" and v is not None and v.text is not None:
                            val = shared[int(v.text)]
                        elif t == "inlineStr":
                            val = "".join(tn.text or "" for tn in c.iter(f"{NS_MAIN}t"))
                        elif v is not None and v.text is not None:
                            val = v.text
                        val = val.replace("_x001A_", "’")
                        val = re.sub(r"_x00[0-1][0-9A-Fa-f]_", "", val).strip()
                        if val:
                            row_map[col_idx] = val
                    if row_map:
                        row_count += 1
                        if row_count <= max_rows_per_sheet:
                            max_col = max(row_map.keys())
                            rows.append([row_map.get(i, "") for i in range(max_col + 1)])
                        else:
                            truncated = True
                    elem.clear()
            sheets_out[name] = {
                "rowCount": row_count,
                "truncated": truncated,
                "rows": rows,
            }
            summary.append({"name": name, "rowCount": row_count, "truncated": truncated})

    payload = {
        "source": xlsx_path.name,
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "sheetsSummary": summary,
        "sheets": sheets_out,
    }
    json_path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    kb = json_path.stat().st_size / 1024
    print(f"  [JSON] {json_path.relative_to(ROOT)} ({kb:.1f} KB, {len(summary)} onglet(s))")
    return {"sheets": len(summary), "sizeKB": round(kb, 1)}


def process_loose_files() -> None:
    print("=== 1. PDF à la racine de data/input/ ===")
    for src_name, dst_rel, desc in PDF_MOVES:
        src = INPUT_DIR / src_name
        dst = INPUT_DIR / dst_rel
        move_if_needed(src, dst)
        if dst.exists():
            extract_pdf_to_txt(dst, dst.with_suffix(".txt"))

    print("\n=== 2. XLSX à la racine de data/input/ ===")
    for src_name, dst_rel, desc in XLSX_MOVES:
        src = INPUT_DIR / src_name
        dst = INPUT_DIR / dst_rel
        move_if_needed(src, dst)
        if dst.exists():
            read_xlsx_to_json(dst, dst.with_suffix(".json"))


def process_fichiers_associes() -> None:
    print("\n=== 3. fichiers_associes_provisoire_050126 -> MG-GME/2026/fichiers_associes/ ===")
    NEW_ASSOC_DIR.mkdir(parents=True, exist_ok=True)
    LATEST_ASSOC_DIR.mkdir(parents=True, exist_ok=True)

    if OLD_ASSOC_DIR.exists():
        for item in sorted(OLD_ASSOC_DIR.iterdir()):
            if item.is_file():
                move_if_needed(item, NEW_ASSOC_DIR / item.name)
        try:
            OLD_ASSOC_DIR.rmdir()
            print(f"  [RM  ] {OLD_ASSOC_DIR.relative_to(ROOT)} (dossier vide supprimé)")
        except OSError:
            pass

    for item in sorted(NEW_ASSOC_DIR.iterdir()):
        if not item.is_file():
            continue
        if item.suffix.lower() == ".xlsx":
            read_xlsx_to_json(item, item.with_suffix(".json"))
        elif item.name.upper() == "FG_ERREURS.TXT":
            raw = item.read_bytes()
            text = raw.decode("cp1252", errors="replace")
            utf8_path = NEW_ASSOC_DIR / "FG_erreurs.utf8.txt"
            utf8_path.write_text(text, encoding="utf-8")
            print(f"  [TXT ] {utf8_path.relative_to(ROOT)} (UTF-8 depuis cp1252)")

    # Synchronise MG-GME/latest/fichiers_associes/
    for item in sorted(NEW_ASSOC_DIR.iterdir()):
        if item.is_file():
            shutil.copy2(item, LATEST_ASSOC_DIR / item.name)
    print(f"  [SYNC] {LATEST_ASSOC_DIR.relative_to(ROOT)} mis à jour")


def sync_ccam_latest() -> None:
    print("\n=== 4. CCAM/latest/ ===")
    ccam_2026 = INPUT_DIR / "CCAM" / "2026"
    ccam_latest = INPUT_DIR / "CCAM" / "latest"
    ccam_latest.mkdir(parents=True, exist_ok=True)
    files_manifest = []
    for item in sorted(ccam_2026.iterdir()):
        if not item.is_file():
            continue
        dst = ccam_latest / item.name
        shutil.copy2(item, dst)
        files_manifest.append({
            "file": item.name,
            "sourceArchive": f"data/input/CCAM/2026/{item.name}",
            "sizeKB": round(item.stat().st_size / 1024, 1),
        })
    manifest = {
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        "activeVersion": "2026 V3",
        "files": files_manifest,
    }
    (ccam_latest / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"  [SYNC] {ccam_latest.relative_to(ROOT)} ({len(files_manifest)} fichiers)")


def write_readmes() -> None:
    print("\n=== 5. README.md ===")
    (INPUT_DIR / "CCAM" / "README.md").write_text(
        """# CCAM descriptive à usage PMSI — Archive structurée

Ce dossier regroupe les fichiers officiels de la CCAM descriptive à usage PMSI, leurs compagnons ouverts (`.txt` UTF-8 / `.json`) et un point d'entrée `latest/`.

## Organisation

- `2026/` :
  - `ccam_2026_descriptive_bo_annexe_ii.pdf` (+ `.txt`) — Annexe II JO, CCAM descriptive 2026 (1 220 p.).
  - `ccam_2026_v3_actualisation.pdf` (+ `.txt`) — Note d'actualisation V3 2026 (JO du 07/10/2026, CCAM V85).
  - `ccam_2026_format_v2.pdf` (+ `.txt`) — Spécification technique du format CCAM descriptive V2.
  - `ccam_2026_v3_liste_analytique.xlsx` (+ `.json`) — Liste analytique complète V3 2026.
  - `ccam_2026_v3_fichier_complementaire.xlsx` (+ `.json`) — Fichier complémentaire V3 2026 (ICR, listes FG MCO).
- `latest/` : Copies des dernières versions actives (indexées dans `latest/manifest.json`).

## Régénération

```bash
python3 scripts/build_remaining_companions.py
```
""",
        encoding="utf-8",
    )
    (INPUT_DIR / "Referentiels" / "README.md").write_text(
        """# Référentiels transversaux PMSI — Archive structurée

Ce dossier regroupe les référentiels transversaux ATIH (hors CIM-10, GHM, GME et CSAR(R)) avec leurs compagnons JSON ouverts.

## Organisation

- `2026/` :
  - `codepost_2026.xlsx` (+ `.json`) — Table des codes postaux / codes géographiques PMSI 2026.
- `2027/` :
  - `ghpc_2027.xlsx` (+ `.json`) — Référentiel des Groupes homogènes de prise en charge (GHPC) HAD 2027.

## Régénération

```bash
python3 scripts/build_remaining_companions.py
```
""",
        encoding="utf-8",
    )
    (NEW_ASSOC_DIR / "README.md").write_text(
        """# Fichiers associés SMR / GME 2026 (version provisoire du 05/01/2026)

Ce dossier regroupe les 11 fichiers associés de la fonction groupage SMR / GME 2026 (anciennement `data/input/fichiers_associes_provisoire_050126/`), accompagnés de leurs compagnons ouverts (`.json` et `.utf8.txt`).

## Contenu

- `ACTES_listes_SPE.xlsx` (+ `.json`) — Listes d'actes spécialisés par GN.
- `ACTES_ponderations.xlsx` (+ `.json`) — Pondérations des actes.
- `CIM_infos_SMR.xlsx` (+ `.json`) — Informations CIM-10 SMR (profils, listes GN/CM).
- `CMA_CCAM.xlsx` (+ `.json`) — Actes CCAM classés CMA (liste 9100).
- `CMA_exclusion.xlsx` (+ `.json`) — Exclusions CMA.
- `CSAR_infos.xlsx` (+ `.json`) — Transcodage CSAR ↔ CSARR provisoire & pondérations modulateurs.
- `FG_erreurs.TXT` (+ `FG_erreurs.utf8.txt`) — Codes erreur de la fonction groupage SMR.
- `GL_infos.xlsx` (+ `.json`) — Règles des groupes de lourdeur (GL).
- `GN_liste_tests.xlsx` (+ `.json`) — Tests d'entrée dans les groupes nosologiques (GN).
- `GR_infos.xlsx` (+ `.json`) — Seuils des groupes de réadaptation (GR).
- `TOTAL_listes_groupes.xlsx` (+ `.json`) — Récapitulatif des listes de groupes.

Les copies actives sont synchronisées dans `data/input/MG-GME/latest/fichiers_associes/` (utilisé par `scripts/build_pmsi_extras.py`).
""",
        encoding="utf-8",
    )
    print("  [MD  ] README.md écrits (CCAM, Referentiels, MG-GME/2026/fichiers_associes)")


def main() -> None:
    process_loose_files()
    process_fichiers_associes()
    sync_ccam_latest()
    write_readmes()
    print("\nTerminé.")


if __name__ == "__main__":
    main()
