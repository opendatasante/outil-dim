#!/usr/bin/env python3
"""
Génère les versions compagnon ouvertes (.json et .txt UTF-8) pour tous les classeurs
de formats ATIH PMSI stockés dans data/input/Formats/, ainsi que le référentiel
d'historique et de diff 2026 -> 2027 (data/generated/formats_history.json).

Zéro dépendance externe : lecture OpenXML (.xlsx) via zipfile + xml.etree.ElementTree.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import unicodedata
import zipfile
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
FORMATS_DIR = ROOT / "data" / "input" / "Formats"
LATEST_DIR = FORMATS_DIR / "latest"
OUT_HISTORY = ROOT / "data" / "generated" / "formats_history.json"

NS_MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
NS_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
NS = {"s": NS_MAIN, "r": NS_REL}

CHAMP_LABELS = {
    "mco": "MCO",
    "had": "HAD",
    "smr": "SMR",
    "psy": "Psychiatrie",
}

FAMILY_LABELS = {
    "standard": "Formats de recueil",
    "anonymes": "Formats anonymes (DRUIDES)",
    "visual": "Formats Visual (e-PMSI)",
}

# Catalogue explicite des 16 classeurs
CATALOG: list[dict[str, str]] = [
    # 2026 Standard
    {
        "id": "mco-standard-2026",
        "year": "2026",
        "family": "standard",
        "champ": "mco",
        "title": "Formats PMSI MCO 2026 (RSS 023/123, FICHCOMP, FICHSUP, RSF…)",
        "relPath": "2026/standard/formats_mco_2026.xlsx",
        "originalName": "formats_mco_2026.xlsx",
        "latestStem": "",
    },
    {
        "id": "had-standard-2026",
        "year": "2026",
        "family": "standard",
        "champ": "had",
        "title": "Formats PMSI HAD 2026 (RPSS, FICHCOMP, FICHSUP, VID-HOSP…)",
        "relPath": "2026/standard/formats_had_2026.xlsx",
        "originalName": "formats_had_2026_0.xlsx",
        "latestStem": "",
    },
    {
        "id": "smr-standard-2026",
        "year": "2026",
        "family": "standard",
        "champ": "smr",
        "title": "Formats PMSI SMR 2026 (RHS M0D/M1D, FICUM, FICHCOMP, FICHSUP…)",
        "relPath": "2026/standard/formats_smr_2026.xlsx",
        "originalName": "formats_smr_2026.xlsx",
        "latestStem": "",
    },
    {
        "id": "psy-standard-2026",
        "year": "2026",
        "family": "standard",
        "champ": "psy",
        "title": "Formats PMSI Psychiatrie 2026 (RPS, RAA, FICHCOMP, FICUM…)",
        "relPath": "2026/standard/formats_psy_2026.xlsx",
        "originalName": "formats_psy_2026_0.xlsx",
        "latestStem": "",
    },
    # 2027 Standard
    {
        "id": "mco-standard-2027",
        "year": "2027",
        "family": "standard",
        "champ": "mco",
        "title": "Formats PMSI MCO 2027 (RSS 024/124, FICHCOMP, FICHSUP, RSF…)",
        "relPath": "2027/standard/formats_mco_2027.xlsx",
        "originalName": "Formats_MCO_2027.xlsx",
        "latestStem": "formats_mco",
    },
    {
        "id": "had-standard-2027",
        "year": "2027",
        "family": "standard",
        "champ": "had",
        "title": "Formats PMSI HAD 2027 (RPSS, FICHCOMP, FICHSUP, VID-HOSP…)",
        "relPath": "2027/standard/formats_had_2027.xlsx",
        "originalName": "Formats_HAD_2027.xlsx",
        "latestStem": "formats_had",
    },
    {
        "id": "smr-standard-2027",
        "year": "2027",
        "family": "standard",
        "champ": "smr",
        "title": "Formats PMSI SMR 2027 (RHS M0D/M1D, FICUM, FICHCOMP, FICHSUP…)",
        "relPath": "2027/standard/formats_smr_2027.xlsx",
        "originalName": "Formats_SMR_2027.xlsx",
        "latestStem": "formats_smr",
    },
    {
        "id": "psy-standard-2027",
        "year": "2027",
        "family": "standard",
        "champ": "psy",
        "title": "Formats PMSI Psychiatrie 2027 (RPS, RAA, FICHCOMP, FICUM…)",
        "relPath": "2027/standard/formats_psy_2027.xlsx",
        "originalName": "Formats_PSY_2027.xlsx",
        "latestStem": "formats_psy",
    },
    # 2026 Anonymes
    {
        "id": "mco-anonymes-2026",
        "year": "2026",
        "family": "anonymes",
        "champ": "mco",
        "title": "Formats anonymes MCO 2026 (HVI, RSA, ANO, FICHCOMP…)",
        "relPath": "2026/anonymes/formats_anonymes_mco_2026.xlsx",
        "originalName": "formats_anonymes_mco_2026_0.xlsx",
        "latestStem": "formats_anonymes_mco",
    },
    {
        "id": "had-anonymes-2026",
        "year": "2026",
        "family": "anonymes",
        "champ": "had",
        "title": "Formats anonymes HAD 2026 (RAPSS, ANO, FICHCOMP, FICHSUP…)",
        "relPath": "2026/anonymes/formats_anonymes_had_2026.xlsx",
        "originalName": "formats_anonymes_had_2026.xlsx",
        "latestStem": "formats_anonymes_had",
    },
    {
        "id": "smr-anonymes-2026",
        "year": "2026",
        "family": "anonymes",
        "champ": "smr",
        "title": "Formats anonymes SMR 2026 (RHA, SHA, ANO, RSFA, FICHCOMP…)",
        "relPath": "2026/anonymes/formats_anonymes_smr_2026.xlsx",
        "originalName": "formats_anonymes_smr_2026.xlsx",
        "latestStem": "formats_anonymes_smr",
    },
    {
        "id": "psy-anonymes-2026",
        "year": "2026",
        "family": "anonymes",
        "champ": "psy",
        "title": "Formats anonymes Psychiatrie 2026 (RPSA, R3A, IUM, FICHCOMP…)",
        "relPath": "2026/anonymes/formats_anonymes_psy_2026.xlsx",
        "originalName": "formats_anonymes_psy_2026.xlsx",
        "latestStem": "formats_anonymes_psy",
    },
    # 2026 Visual
    {
        "id": "mco-visual-2026",
        "year": "2026",
        "family": "visual",
        "champ": "mco",
        "title": "Formats Visual MCO 2026 (Valo, LAMDA, ACE, Qualité, Non Valo)",
        "relPath": "2026/visual/formats_visual_mco_2026.xlsx",
        "originalName": "formats_visual_mco_2026_0.xlsx",
        "latestStem": "formats_visual_mco",
    },
    {
        "id": "had-visual-2026",
        "year": "2026",
        "family": "visual",
        "champ": "had",
        "title": "Formats Visual HAD 2026 (Qualité & Groupage DGF/OQN)",
        "relPath": "2026/visual/formats_visual_had_2026.xlsx",
        "originalName": "formats_visual_had_2026.xlsx",
        "latestStem": "formats_visual_had",
    },
    {
        "id": "smr-visual-2026",
        "year": "2026",
        "family": "visual",
        "champ": "smr",
        "title": "Formats Visual SMR 2026 (Valo SEJ DGF)",
        "relPath": "2026/visual/formats_visual_smr_2026.xlsx",
        "originalName": "formats_visual_smr_2026_0.xlsx",
        "latestStem": "formats_visual_smr",
    },
    {
        "id": "psy-visual-2026",
        "year": "2026",
        "family": "visual",
        "champ": "psy",
        "title": "Formats Visual Psychiatrie 2026 (Qualité DGF/OQN)",
        "relPath": "2026/visual/formats_visual_psy_2026.xlsx",
        "originalName": "formats_visual_psy_2026.xlsx",
        "latestStem": "formats_visual_psy",
    },
]


def norm_text(s: str) -> str:
    s = s.replace("\xa0", " ").replace("\u2019", "'").replace("\u2018", "'")
    s = re.sub(r"\s+", " ", s).strip()
    return s


def fold_key(s: str) -> str:
    s = norm_text(s).lower()
    s = unicodedata.normalize("NFKD", s)
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    return s


def normalize_sheet_key(name: str) -> str:
    """Clé de rapprochement robuste entre deux campagnes (ex: RSS format 023 ↔ 024)."""
    k = fold_key(name)
    # Normalise les numéros de format RSS (023/024, 123/124) et années
    k = re.sub(r"\bformat\s+0?\d{2,3}\b", "format", k)
    k = re.sub(r"\b202\d\b", "", k)
    k = re.sub(r"\s+", " ", k).strip()
    return k


def col_to_idx(col_ref: str) -> int:
    m = re.match(r"([A-Z]+)", col_ref)
    if not m:
        return 0
    idx = 0
    for ch in m.group(1):
        idx = idx * 26 + (ord(ch) - ord("A") + 1)
    return idx - 1


def parse_cell_ref(ref: str) -> tuple[int, int]:
    m = re.match(r"([A-Z]+)(\d+)", ref)
    if not m:
        return (0, 0)
    return (int(m.group(2)) - 1, col_to_idx(m.group(1)))


def read_xlsx(path: Path) -> list[dict[str, Any]]:
    """Lit toutes les feuilles d'un classeur .xlsx en respectant les indices de colonnes et merges."""
    sheets_out: list[dict[str, Any]] = []
    with zipfile.ZipFile(path, "r") as z:
        sst: list[str] = []
        if "xl/sharedStrings.xml" in z.namelist():
            root = ET.fromstring(z.read("xl/sharedStrings.xml"))
            for si in root.findall("s:si", NS):
                parts = [t.text or "" for t in si.iter(f"{{{NS_MAIN}}}t")]
                sst.append("".join(parts))

        wb = ET.fromstring(z.read("xl/workbook.xml"))
        rels = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        rel_map: dict[str, str] = {}
        for r in rels:
            rid = r.attrib.get("Id", "")
            target = r.attrib.get("Target", "")
            rel_map[rid] = target

        for sh_el in wb.findall(".//s:sheet", NS):
            raw_name = sh_el.attrib.get("name", "")
            state = sh_el.attrib.get("state", "visible")
            if state == "hidden":
                continue
            rid = sh_el.attrib.get(f"{{{NS_REL}}}id", "")
            target = rel_map.get(rid, "").lstrip("/")
            if not target:
                continue
            if not target.startswith("xl/"):
                target = "xl/" + target
            if target not in z.namelist():
                continue

            ws = ET.fromstring(z.read(target))
            # Extract cells with exact (row, col) coords
            grid: dict[int, dict[int, str]] = {}
            max_row = -1
            max_col = -1
            for row_el in ws.findall(".//s:sheetData/s:row", NS):
                r_num_attr = row_el.attrib.get("r")
                fallback_r = int(r_num_attr) - 1 if r_num_attr and r_num_attr.isdigit() else max_row + 1
                for c_el in row_el.findall("s:c", NS):
                    ref = c_el.attrib.get("r", "")
                    if ref:
                        r_idx, c_idx = parse_cell_ref(ref)
                    else:
                        r_idx, c_idx = fallback_r, 0
                    c_type = c_el.attrib.get("t", "")
                    v_el = c_el.find("s:v", NS)
                    val = ""
                    if c_type == "s" and v_el is not None and v_el.text is not None:
                        s_i = int(v_el.text)
                        if 0 <= s_i < len(sst):
                            val = sst[s_i]
                    elif c_type == "inlineStr":
                        val = "".join(t.text or "" for t in c_el.iter(f"{{{NS_MAIN}}}t"))
                    elif c_type == "b" and v_el is not None:
                        val = "TRUE" if v_el.text == "1" else "FALSE"
                    elif v_el is not None and v_el.text is not None:
                        val = v_el.text
                    # Ignore blank noise
                    if val != "":
                        grid.setdefault(r_idx, {})[c_idx] = val.replace("\xa0", " ").strip()
                        if r_idx > max_row:
                            max_row = r_idx
                        if c_idx > max_col:
                            max_col = c_idx

            # Handle small merges only on header rows? No, keep cell values explicit on rows
            # Convert sparse grid to dense trimmed rows (cap max_col to 20 to avoid stray formatting cols)
            cap_col = min(max_col + 1, 22)
            rows: list[list[str]] = []
            for r_i in range(max_row + 1):
                rmap = grid.get(r_i)
                if not rmap:
                    continue
                row_vals = [rmap.get(c_i, "") for c_i in range(cap_col)]
                while row_vals and row_vals[-1] == "":
                    row_vals.pop()
                if any(v.strip() for v in row_vals):
                    rows.append([re.sub(r"[ \t]+", " ", v).strip() for v in row_vals])

            # Read merged cell info for label spans if present (useful for RHA/RSA)
            merges: list[tuple[int, int, int, int]] = []
            for mc in ws.findall(".//s:mergeCells/s:mergeCell", NS):
                mref = mc.attrib.get("ref", "")
                if ":" in mref:
                    a, b = mref.split(":", 1)
                    r1, c1 = parse_cell_ref(a)
                    r2, c2 = parse_cell_ref(b)
                    merges.append((r1, c1, r2, c2))

            sheets_out.append({
                "name": norm_text(raw_name),
                "rawName": raw_name,
                "rows": rows,
                "merges": merges,
            })
    return sheets_out


def _map_columns(header_row: list[str]) -> dict[str, int]:
    """Détecte les colonnes sémantiques dans une ligne d'en-tête."""
    cols: dict[str, int] = {}
    for idx, cell in enumerate(header_row):
        k = fold_key(cell)
        if not k:
            continue
        if "libelle" in k and "label" not in cols:
            cols["label"] = idx
        elif k in ("champ", "variable", "nom du champ", "nom", "code", "colonne") and "label" not in cols:
            cols["label"] = idx
        elif ("taille" in k or "longueur" in k) and "size" not in cols:
            cols["size"] = idx
        elif k.startswith("debut") and "start" not in cols:
            cols["start"] = idx
        elif k.startswith("fin") and "end" not in cols:
            cols["end"] = idx
        elif "type de donnees" in k or (k == "type" and "dataType" not in cols):
            cols["dataType"] = idx
        elif "precision" in k and "precision" not in cols:
            cols["precision"] = idx
        elif "obligatoire" in k and "mandatory" not in cols:
            cols["mandatory"] = idx
        elif ("cadrage" in k or "remplissage" in k) and "alignment" not in cols:
            cols["alignment"] = idx
        elif ("modalite" in k or "valeur" in k) and "modalities" not in cols:
            cols["modalities"] = idx
        elif ("description" in k or "commentaire" in k or "observation" in k or "regle" in k) and "notes" not in cols:
            cols["notes"] = idx
        elif "format" in k and "dataType" not in cols and "libelle" not in k:
            cols["precision"] = cols.get("precision", idx)
    return cols


def extract_sheet_spec(raw_sheet: dict[str, Any]) -> dict[str, Any]:
    name = raw_sheet["name"]
    rows: list[list[str]] = raw_sheet["rows"]
    sheet_key = normalize_sheet_key(name)

    # Skip pure legend/TOC? Still keep metadata + rows summary
    is_intro = fold_key(name) in ("presentation", "legende", "sommaire", "historique", "modifications")

    # Find header row within first 18 rows
    header_idx = -1
    col_map: dict[str, int] = {}
    for idx, row in enumerate(rows[:20]):
        joined = fold_key(" ".join(row))
        has_label = any(
            fold_key(c) in ("libelle", "nom", "champ", "variable", "nom du champ", "colonne")
            or "libelle" in fold_key(c)
            for c in row
        )
        has_pos_or_desc = any(
            w in joined for w in ("taille", "debut", "description", "longueur", "type", "obligatoire", "modalite", "valeur")
        )
        if has_label and has_pos_or_desc and len([c for c in row if c]) >= 2:
            cm = _map_columns(row)
            if "label" in cm and len(cm) >= 2:
                header_idx = idx
                col_map = cm
                break

    meta_lines: list[str] = []
    record_length = ""
    applicability = ""
    sector = ""
    format_code = ""
    delimited = False

    meta_rows = rows[:header_idx] if header_idx > 0 else rows[:6]
    for r in meta_rows:
        txt = " | ".join(c for c in r if c)
        if not txt:
            continue
        meta_lines.append(txt)
        fk = fold_key(txt)
        if not applicability and any(w in fk for w in ("a partir de", "applicable", "a compter de")):
            for c in r:
                if any(w in fold_key(c) for w in ("a partir de", "applicable", "a compter de")):
                    applicability = norm_text(c)
                    break
        if not sector and any(w in fk for w in ("dgf", "ex dg", "ex oqn", "oqn", "daf")):
            sector = norm_text(r[0]) if len(r[0]) < 45 else norm_text(txt[:60])
        if not record_length and "nombre de caracteres" in fk:
            m = re.search(r"(\d{2,5})", txt)
            if m:
                record_length = m.group(1)
        if "delimiteur" in fk or "csv" in fold_key(name):
            delimited = True

    fields: list[dict[str, str]] = []
    if header_idx >= 0:
        header_row = rows[header_idx]
        lbl_col = col_map.get("label", 0)
        size_col = col_map.get("size")
        start_col = col_map.get("start")
        end_col = col_map.get("end")
        # Determine how many leading columns can hold hierarchical label parts (e.g. RHA)
        first_data_col = min(
            [c for c in (size_col, start_col, end_col, col_map.get("dataType"), col_map.get("notes")) if c is not None and c > lbl_col],
            default=lbl_col + 1,
        )

        # For fixed-width tables, detect trailing free-text notes col if not mapped
        max_mapped = max(col_map.values(), default=0)

        for r in rows[header_idx + 1 :]:
            def get_col(ci: int | None) -> str:
                if ci is None or ci >= len(r):
                    return ""
                return norm_text(r[ci])

            # Gather hierarchical label across [lbl_col .. first_data_col)
            lbl_parts = [norm_text(r[c]) for c in range(lbl_col, min(first_data_col, len(r))) if r[c].strip()]
            label = " — ".join(lbl_parts)
            size = get_col(size_col)
            start = get_col(start_col)
            end = get_col(end_col)
            data_type = get_col(col_map.get("dataType"))
            precision = get_col(col_map.get("precision"))
            mandatory = get_col(col_map.get("mandatory"))
            alignment = get_col(col_map.get("alignment"))
            modalities = get_col(col_map.get("modalities"))
            notes = get_col(col_map.get("notes"))

            # Append unmapped trailing column text to notes if relevant
            if not notes and max_mapped + 1 < len(r):
                extra = " ".join(norm_text(c) for c in r[max_mapped + 1 :] if c.strip())
                if extra:
                    notes = extra

            # Skip pure empty or repeated header rows
            if not label and not size and not start and not notes:
                continue
            fk_lbl = fold_key(label)
            if fk_lbl == "libelle" or (fk_lbl == "" and fold_key(size) == "taille"):
                continue
            if label and re.fullmatch(r"[.\u2026()\s]+", label) and not fk_lbl:
                continue

            # Skip purely decorative section banners only if no size/start/end/type/notes
            is_banner = (
                not size
                and not start
                and not end
                and not data_type
                and not mandatory
                and not modalities
                and not notes
                and not precision
                and not alignment
                and len(lbl_parts) == 1
            )
            if is_banner and not delimited:
                # Could still be a separator note or group heading like "Zone fixe"
                fields.append({
                    "label": label,
                    "size": "",
                    "start": "",
                    "end": "",
                    "dataType": "",
                    "precision": "",
                    "mandatory": "",
                    "alignment": "",
                    "modalities": "",
                    "notes": "",
                    "isGroup": "1",
                })
                continue

            # Capture fixed format version code (e.g. M0D, 024, 124, H0F, P12)
            if not format_code and ("version" in fk_lbl or ("format" in fk_lbl and ("n" in fk_lbl or "num" in fk_lbl))):
                if precision.lower().startswith("valeur fixe") and modalities:
                    format_code = modalities.split()[0][:10]
                elif re.fullmatch(r"[A-Z0-9]{2,5}", modalities):
                    format_code = modalities

            if not label:
                hint = (modalities or notes or "").split("\n")[0][:60].strip()
                pos_txt = f"pos. {start}" if start else "champ"
                label = f"[Sans libellé — {pos_txt}] {hint}".strip() if hint else f"[Sans libellé — {pos_txt}]"

            fields.append({
                "label": label,
                "size": _clean_num(size),
                "start": _clean_num(start),
                "end": _clean_num(end),
                "dataType": data_type,
                "precision": precision,
                "mandatory": mandatory,
                "alignment": alignment,
                "modalities": modalities,
                "notes": notes,
            })

    # If no structured header found (e.g. Présentation / Conventions), store compact rows
    raw_lines: list[str] = []
    if not fields:
        for r in rows[:200]:
            line = " | ".join(norm_text(c) for c in r if c.strip())
            if line:
                raw_lines.append(line)

    # Prefer explicit format code in sheet name (e.g. "RSS groupé format 124")
    m_name_fmt = re.search(r"format\s+([0-9A-Z]{2,5})", name, re.I)
    if m_name_fmt:
        format_code = m_name_fmt.group(1).upper()

    data_fields = [f for f in fields if not f.get("isGroup")]
    return {
        "name": name,
        "key": sheet_key,
        "isIntro": is_intro,
        "formatCode": format_code,
        "recordLength": record_length,
        "applicability": applicability,
        "sector": sector,
        "delimited": delimited,
        "meta": meta_lines[:6],
        "fieldCount": len(data_fields),
        "fields": data_fields,
        "rawLines": raw_lines,
    }


def _clean_num(v: str) -> str:
    if not v:
        return ""
    if re.fullmatch(r"\d+\.0+", v):
        return v.split(".")[0]
    return v


def write_companions(entry: dict[str, str], parsed_sheets: list[dict[str, Any]], file_hash: str, file_size: int) -> dict[str, Any]:
    src_path = FORMATS_DIR / entry["relPath"]
    json_path = src_path.with_suffix(".json")
    txt_path = src_path.with_suffix(".txt")

    payload = {
        "id": entry["id"],
        "year": entry["year"],
        "family": entry["family"],
        "champ": entry["champ"],
        "title": entry["title"],
        "originalName": entry["originalName"],
        "sourceFile": f"data/input/Formats/{entry['relPath']}",
        "sha256": file_hash,
        "sizeBytes": file_size,
        "sheetCount": len(parsed_sheets),
        "fieldCount": sum(s["fieldCount"] for s in parsed_sheets),
        "sheets": parsed_sheets,
    }
    json_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    # Build clean readable UTF-8 .txt companion
    txt_lines: list[str] = [
        f"# {entry['title']}",
        f"# Année : {entry['year']} | Famille : {FAMILY_LABELS[entry['family']]} | Champ : {CHAMP_LABELS[entry['champ']]}",
        f"# Source : data/input/Formats/{entry['relPath']} (origine : {entry['originalName']})",
        f"# Feuilles : {len(parsed_sheets)} | Champs structurés : {payload['fieldCount']}",
        "",
    ]
    for sh in parsed_sheets:
        txt_lines.append("=" * 80)
        hdr = f"## {sh['name']}"
        if sh["formatCode"]:
            hdr += f" [format {sh['formatCode']}]"
        if sh["recordLength"]:
            hdr += f" — {sh['recordLength']} car."
        if sh["applicability"]:
            hdr += f" — {sh['applicability']}"
        txt_lines.append(hdr)
        if sh["meta"]:
            for m in sh["meta"][:3]:
                txt_lines.append(f"  > {m}")
        if sh["fields"]:
            txt_lines.append("Libellé;Début;Fin;Taille;Type;Obligatoire;Précision;Modalités;Notes")
            for f in sh["fields"]:
                row = [
                    f["label"], f["start"], f["end"], f["size"],
                    f["dataType"], f["mandatory"], f["precision"], f["modalities"], f["notes"],
                ]
                txt_lines.append(";".join(c.replace(";", ",").replace("\n", " ") for c in row))
        else:
            for rl in sh["rawLines"]:
                txt_lines.append(rl)
        txt_lines.append("")

    txt_path.write_text("\n".join(txt_lines), encoding="utf-8")

    # Copy companions into latest/ when designated
    if entry.get("latestStem"):
        stem = entry["latestStem"]
        shutil.copy2(json_path, LATEST_DIR / f"{stem}.json")
        shutil.copy2(txt_path, LATEST_DIR / f"{stem}.txt")

    return payload


def _field_match_key(f: dict[str, str], idx: int) -> str:
    k = fold_key(f["label"])
    # Normalize year or format code inside label for matching
    k = re.sub(r"\b202\d\b", "", k)
    k = re.sub(r"\s+", " ", k).strip()
    return k or f"__row_{idx}"


def _compare_field_attrs(a: dict[str, str], b: dict[str, str]) -> list[dict[str, str]]:
    checks = [
        ("label", "Libellé"),
        ("start", "Début"),
        ("end", "Fin"),
        ("size", "Taille"),
        ("dataType", "Type"),
        ("mandatory", "Oblig."),
        ("precision", "Précision"),
        ("alignment", "Cadrage"),
        ("modalities", "Modalités"),
        ("notes", "Notes"),
    ]
    changes: list[dict[str, str]] = []
    for attr, label in checks:
        va = norm_text(a.get(attr, ""))
        vb = norm_text(b.get(attr, ""))
        if va == vb:
            continue
        # Ignore trivial trailing punctuation or spacing case differences on long labels
        if attr in ("label", "precision", "notes", "modalities") and fold_key(va) == fold_key(vb):
            continue
        changes.append({"attr": attr, "label": label, "before": va, "after": vb})
    return changes


def diff_sheet_pair(sh_old: dict[str, Any], sh_new: dict[str, Any]) -> dict[str, Any]:
    """Compare deux feuilles homologues (2026 → 2027) champ par champ."""
    old_fields = sh_old["fields"]
    new_fields = sh_new["fields"]

    # Intro/text-only sheets (Présentation, Conventions…)
    if not old_fields and not new_fields:
        old_lines = set(sh_old["rawLines"])
        new_lines = set(sh_new["rawLines"])
        added_l = [l for l in sh_new["rawLines"] if l not in old_lines]
        removed_l = [l for l in sh_old["rawLines"] if l not in new_lines]
        status = "modified" if (added_l or removed_l) else "unchanged"
        return {
            "key": sh_new["key"],
            "nameBefore": sh_old["name"],
            "nameAfter": sh_new["name"],
            "formatBefore": sh_old["formatCode"],
            "formatAfter": sh_new["formatCode"],
            "lengthBefore": sh_old["recordLength"],
            "lengthAfter": sh_new["recordLength"],
            "status": status,
            "isTextSheet": True,
            "fieldsAdded": len(added_l),
            "fieldsModified": 0,
            "fieldsRemoved": len(removed_l),
            "fieldDiffs": [
                {"status": "added", "label": l, "changes": []} for l in added_l[:30]
            ] + [
                {"status": "removed", "label": l, "changes": []} for l in removed_l[:30]
            ],
        }

    # Build occurrence-aware keys so repeated field names (e.g. "Filler", "Blanc") match in order
    def index_fields(flist: list[dict[str, str]]) -> dict[str, dict[str, str]]:
        counts: dict[str, int] = {}
        out: dict[str, dict[str, str]] = {}
        for i, f in enumerate(flist):
            base = _field_match_key(f, i)
            c = counts.get(base, 0)
            counts[base] = c + 1
            ukey = f"{base}#{c}" if c > 0 else base
            out[ukey] = f
        return out

    old_map = index_fields(old_fields)
    new_map = index_fields(new_fields)

    field_diffs: list[dict[str, Any]] = []
    added_n = mod_n = rem_n = 0

    # Walk in 2027 order first for readability
    seen_old: set[str] = set()
    for k, nf in new_map.items():
        if k in old_map:
            seen_old.add(k)
            of = old_map[k]
            changes = _compare_field_attrs(of, nf)
            # Only flag meaningful diffs (ignore pure position shift when size/type/label unchanged?)
            # Keep position shifts too because ATIH fixed-width parsers care about Début/Fin!
            if changes:
                # Classify substantive vs position-only shift
                attrs = {c["attr"] for c in changes}
                pos_only = attrs.issubset({"start", "end"})
                mod_n += 1
                field_diffs.append({
                    "status": "modified",
                    "posOnly": pos_only,
                    "label": nf["label"],
                    "posBefore": f"{of['start']}–{of['end']}" if of["start"] else "",
                    "posAfter": f"{nf['start']}–{nf['end']}" if nf["start"] else "",
                    "sizeBefore": of["size"],
                    "sizeAfter": nf["size"],
                    "changes": changes,
                })
        else:
            added_n += 1
            field_diffs.append({
                "status": "added",
                "posOnly": False,
                "label": nf["label"],
                "posBefore": "",
                "posAfter": f"{nf['start']}–{nf['end']}" if nf["start"] else "",
                "sizeBefore": "",
                "sizeAfter": nf["size"],
                "dataType": nf["dataType"],
                "mandatory": nf["mandatory"],
                "modalities": nf["modalities"],
                "notes": nf["notes"],
                "changes": [],
            })

    for k, of in old_map.items():
        if k not in seen_old:
            rem_n += 1
            field_diffs.append({
                "status": "removed",
                "posOnly": False,
                "label": of["label"],
                "posBefore": f"{of['start']}–{of['end']}" if of["start"] else "",
                "posAfter": "",
                "sizeBefore": of["size"],
                "sizeAfter": "",
                "dataType": of["dataType"],
                "mandatory": of["mandatory"],
                "modalities": of["modalities"],
                "notes": of["notes"],
                "changes": [],
            })

    name_changed = sh_old["name"] != sh_new["name"]
    fmt_changed = sh_old["formatCode"] != sh_new["formatCode"] and bool(sh_old["formatCode"] or sh_new["formatCode"])
    len_changed = sh_old["recordLength"] != sh_new["recordLength"] and bool(sh_old["recordLength"] or sh_new["recordLength"])
    status = "modified" if (field_diffs or name_changed or fmt_changed or len_changed) else "unchanged"

    return {
        "key": sh_new["key"],
        "nameBefore": sh_old["name"],
        "nameAfter": sh_new["name"],
        "formatBefore": sh_old["formatCode"],
        "formatAfter": sh_new["formatCode"],
        "lengthBefore": sh_old["recordLength"],
        "lengthAfter": sh_new["recordLength"],
        "status": status,
        "isTextSheet": False,
        "fieldsAdded": added_n,
        "fieldsModified": mod_n,
        "fieldsRemoved": rem_n,
        "fieldDiffs": field_diffs,
    }


def build_champ_comparison(champ: str, doc26: dict[str, Any], doc27: dict[str, Any]) -> dict[str, Any]:
    map26 = {s["key"]: s for s in doc26["sheets"]}
    map27 = {s["key"]: s for s in doc27["sheets"]}

    sheets_diff: list[dict[str, Any]] = []
    seen26: set[str] = set()
    s_add = s_mod = s_rem = s_unc = 0
    f_add = f_mod = f_rem = 0
    format_shifts: list[str] = []

    for s27 in doc27["sheets"]:
        k = s27["key"]
        if k in map26:
            seen26.add(k)
            s26 = map26[k]
            d = diff_sheet_pair(s26, s27)
            if d["status"] == "modified":
                s_mod += 1
            else:
                s_unc += 1
            f_add += d["fieldsAdded"]
            f_mod += d["fieldsModified"]
            f_rem += d["fieldsRemoved"]
            if d["formatBefore"] and d["formatAfter"] and d["formatBefore"] != d["formatAfter"]:
                format_shifts.append(f"{d['formatBefore']} → {d['formatAfter']}")
            sheets_diff.append(d)
        else:
            s_add += 1
            f_add += s27["fieldCount"]
            sheets_diff.append({
                "key": k,
                "nameBefore": "",
                "nameAfter": s27["name"],
                "formatBefore": "",
                "formatAfter": s27["formatCode"],
                "lengthBefore": "",
                "lengthAfter": s27["recordLength"],
                "status": "added",
                "isTextSheet": s27["fieldCount"] == 0,
                "fieldsAdded": s27["fieldCount"],
                "fieldsModified": 0,
                "fieldsRemoved": 0,
                "fieldDiffs": [
                    {
                        "status": "added",
                        "posOnly": False,
                        "label": f["label"],
                        "posBefore": "",
                        "posAfter": f"{f['start']}–{f['end']}" if f["start"] else "",
                        "sizeBefore": "",
                        "sizeAfter": f["size"],
                        "dataType": f["dataType"],
                        "mandatory": f["mandatory"],
                        "modalities": f["modalities"],
                        "notes": f["notes"],
                        "changes": [],
                    }
                    for f in s27["fields"][:80]
                ],
            })

    for s26 in doc26["sheets"]:
        if s26["key"] not in seen26:
            s_rem += 1
            f_rem += s26["fieldCount"]
            sheets_diff.append({
                "key": s26["key"],
                "nameBefore": s26["name"],
                "nameAfter": "",
                "formatBefore": s26["formatCode"],
                "formatAfter": "",
                "lengthBefore": s26["recordLength"],
                "lengthAfter": "",
                "status": "removed",
                "isTextSheet": s26["fieldCount"] == 0,
                "fieldsAdded": 0,
                "fieldsModified": 0,
                "fieldsRemoved": s26["fieldCount"],
                "fieldDiffs": [
                    {
                        "status": "removed",
                        "posOnly": False,
                        "label": f["label"],
                        "posBefore": f"{f['start']}–{f['end']}" if f["start"] else "",
                        "posAfter": "",
                        "sizeBefore": f["size"],
                        "sizeAfter": "",
                        "dataType": f["dataType"],
                        "mandatory": f["mandatory"],
                        "modalities": f["modalities"],
                        "notes": f["notes"],
                        "changes": [],
                    }
                    for f in s26["fields"][:80]
                ],
            })

    # Sort modified/added/removed first for quick review, then unchanged
    order = {"modified": 0, "added": 1, "removed": 2, "unchanged": 3}
    sheets_diff.sort(key=lambda x: (order.get(x["status"], 9), -(x["fieldsAdded"] + x["fieldsModified"] + x["fieldsRemoved"])))

    return {
        "champ": champ,
        "champLabel": CHAMP_LABELS[champ],
        "fromYear": "2026",
        "toYear": "2027",
        "fromDocId": doc26["id"],
        "toDocId": doc27["id"],
        "fromSheetCount": doc26["sheetCount"],
        "toSheetCount": doc27["sheetCount"],
        "sheetsAdded": s_add,
        "sheetsModified": s_mod,
        "sheetsRemoved": s_rem,
        "sheetsUnchanged": s_unc,
        "fieldsAdded": f_add,
        "fieldsModified": f_mod,
        "fieldsRemoved": f_rem,
        "formatShifts": sorted(set(format_shifts)),
        "sheets": sheets_diff,
    }


def main() -> None:
    docs_by_id: dict[str, dict[str, Any]] = {}
    catalog_summary: list[dict[str, Any]] = []
    manifest_files: list[dict[str, Any]] = []

    print(f"Processing {len(CATALOG)} format workbooks in {FORMATS_DIR} ...")
    for entry in CATALOG:
        src_path = FORMATS_DIR / entry["relPath"]
        if not src_path.exists():
            print(f"  MISSING: {src_path}")
            continue
        raw_bytes = src_path.read_bytes()
        sha = hashlib.sha256(raw_bytes).hexdigest()
        raw_sheets = read_xlsx(src_path)
        parsed_sheets = [extract_sheet_spec(s) for s in raw_sheets]
        payload = write_companions(entry, parsed_sheets, sha, len(raw_bytes))
        docs_by_id[entry["id"]] = payload

        rel_json = str(src_path.with_suffix(".json").relative_to(ROOT))
        rel_txt = str(src_path.with_suffix(".txt").relative_to(ROOT))
        catalog_summary.append({
            "id": entry["id"],
            "year": entry["year"],
            "family": entry["family"],
            "familyLabel": FAMILY_LABELS[entry["family"]],
            "champ": entry["champ"],
            "champLabel": CHAMP_LABELS[entry["champ"]],
            "title": entry["title"],
            "originalName": entry["originalName"],
            "sourceFile": f"data/input/Formats/{entry['relPath']}",
            "jsonFile": rel_json,
            "txtFile": rel_txt,
            "sheetCount": payload["sheetCount"],
            "fieldCount": payload["fieldCount"],
            "sizeBytes": len(raw_bytes),
            "sha256": sha[:12],
            "latestStem": entry["latestStem"],
            "sheets": [
                {
                    "name": s["name"],
                    "key": s["key"],
                    "formatCode": s["formatCode"],
                    "recordLength": s["recordLength"],
                    "applicability": s["applicability"],
                    "fieldCount": s["fieldCount"],
                }
                for s in parsed_sheets
            ],
        })
        if entry["latestStem"]:
            manifest_files.append({
                "latestFile": f"{entry['latestStem']}.xlsx",
                "companions": [f"{entry['latestStem']}.json", f"{entry['latestStem']}.txt"],
                "fromSource": f"data/input/Formats/{entry['relPath']}",
                "year": entry["year"],
                "family": entry["family"],
                "champ": entry["champ"],
                "sha256": sha,
            })
        print(f"  OK {entry['id']:22s}  sheets={payload['sheetCount']:2d}  fields={payload['fieldCount']:4d}")

    comparisons: dict[str, dict[str, Any]] = {}
    for champ in ("mco", "had", "smr", "psy"):
        d26 = docs_by_id.get(f"{champ}-standard-2026")
        d27 = docs_by_id.get(f"{champ}-standard-2027")
        if d26 and d27:
            cmp_data = build_champ_comparison(champ, d26, d27)
            comparisons[champ] = cmp_data
            print(
                f"  DIFF {champ.upper():3s} 2026->2027: "
                f"sheets +{cmp_data['sheetsAdded']} ~{cmp_data['sheetsModified']} -{cmp_data['sheetsRemoved']} ={cmp_data['sheetsUnchanged']} | "
                f"fields +{cmp_data['fieldsAdded']} ~{cmp_data['fieldsModified']} -{cmp_data['fieldsRemoved']} | "
                f"formats={cmp_data['formatShifts']}"
            )

    OUT_HISTORY.parent.mkdir(parents=True, exist_ok=True)
    history = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "sourceDir": "data/input/Formats",
        "coverageNote": "Les classeurs 2027 couvrent les formats de recueil standard (MCO, HAD, SMR, Psychiatrie). Les formats anonymes (DRUIDES) et Visual (e-PMSI) sont archivés pour la campagne 2026.",
        "documents": catalog_summary,
        "comparisons": comparisons,
    }
    OUT_HISTORY.write_text(json.dumps(history, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {OUT_HISTORY} ({OUT_HISTORY.stat().st_size / 1024:.1f} KB)")

    # Write manifest.json in latest/
    manifest = {
        "generatedAt": history["generatedAt"],
        "description": "Copies de référence des derniers classeurs de formats ATIH PMSI disponibles (2027 standard, 2026 anonymes & visual).",
        "files": manifest_files,
    }
    (LATEST_DIR / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    # Write README.md in data/input/Formats/
    readme = [
        "# Formats ATIH PMSI — Référentiel versionné",
        "",
        "Ce dossier regroupe les classeurs officiels de description des formats PMSI (`.xlsx`) accompagnés de leurs versions compagnon ouvertes (`.json` structuré et `.txt` UTF-8 délimité par `;`).",
        "",
        "## Organisation",
        "",
        "- `2026/standard/` : formats de recueil MCO, HAD, SMR, Psychiatrie (campagne 2026).",
        "- `2026/anonymes/` : formats anonymes DRUIDES (RSA, RAPSS, RHA, RPSA, R3A, ANO, RSFA…).",
        "- `2026/visual/` : formats de restitution Visual e-PMSI (Qualité, Valo, Groupage, Non Valo).",
        "- `2027/standard/` : formats de recueil MCO, HAD, SMR, Psychiatrie (campagne 2027).",
        "- `latest/` : copies uniques de la dernière version disponible de chaque famille (avec `manifest.json`).",
        "",
        "## Fichiers archivés",
        "",
        "| Campagne | Famille | Champ | Feuilles | Champs | Fichier | Nom d'origine |",
        "|---|---|---|---:|---:|---|---|",
    ]
    for d in catalog_summary:
        readme.append(
            f"| {d['year']} | {d['familyLabel']} | {d['champLabel']} | {d['sheetCount']} | {d['fieldCount']} | `{d['sourceFile']}` | `{d['originalName']}` |"
        )
    readme.extend([
        "",
        "## Régénération",
        "",
        "```bash",
        "python3 scripts/build_formats_companions.py",
        "```",
        "",
        "> **Note de couverture** : seuls les formats de recueil standard sont présents pour 2027 dans les sources importées. Les classeurs `anonymes` et `visual` correspondent à la campagne 2026.",
        "",
    ])
    (FORMATS_DIR / "README.md").write_text("\n".join(readme), encoding="utf-8")
    print("Wrote latest/manifest.json and README.md")


if __name__ == "__main__":
    main()
