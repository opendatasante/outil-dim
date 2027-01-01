"""Extrait les annexes tarifaires SMR 2026 depuis
data/input/Financement/latest/financement_smr_annexes_tarifaires.xlsx
vers data/generated/smr_tarifs_2026.json (uniquement stdlib Python).
"""

from __future__ import annotations

import json
import os
import re
import xml.etree.ElementTree as ET
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
XLSX_PATH = os.path.join(ROOT, "data", "input", "Financement", "latest", "financement_smr_annexes_tarifaires.xlsx")
OUT_PATH = os.path.join(ROOT, "data", "generated", "smr_tarifs_2026.json")

NS_MAIN = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
NS_REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
COL_RE = re.compile(r"^([A-Z]+)")


def read_sheet_rows(zf: zipfile.ZipFile, shared: list[str], rel_map: dict[str, str], sheet_name: str) -> list[dict[int, str]]:
    wb_root = ET.fromstring(zf.read("xl/workbook.xml"))
    target = None
    for sh in wb_root.iter(f"{NS_MAIN}sheet"):
        if sh.attrib.get("name") == sheet_name:
            rid = sh.attrib[f"{NS_REL}id"]
            target = rel_map[rid]
            if not target.startswith("xl/"):
                target = "xl/" + target
            break
    if target is None:
        raise ValueError(f"Onglet introuvable : {sheet_name}")

    rows: list[dict[int, str]] = []
    with zf.open(target) as stream:
        for _, elem in ET.iterparse(stream, events=("end",)):
            if elem.tag != f"{NS_MAIN}row":
                continue
            row: dict[int, str] = {}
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
                row[col_idx] = val.strip()
            if any(row.values()):
                rows.append(row)
            elem.clear()
    return rows


def to_num(val: str) -> float | None:
    if not val:
        return None
    cleaned = val.replace(" ", "").replace("\xa0", "").replace(",", ".")
    try:
        return round(float(cleaned), 4)
    except ValueError:
        return None


def parse_gmt_rows(rows: list[dict[int, str]]) -> list[dict]:
    out = []
    for r in rows:
        gmt = r.get(0, "")
        gme = r.get(1, "")
        # Ignore les lignes de titre / en-tête
        if not re.match(r"^\d{3,4}$", gmt) or not re.match(r"^[0-9A-Z]{6,8}$", gme):
            continue
        gmt_pad = gmt.zfill(4)
        out.append({
            "gmt": gmt_pad,
            "gme": gme,
            "label": r.get(2, ""),
            "dzf": to_num(r.get(3, "")),
            "fzf": to_num(r.get(4, "")),
            "tzb": to_num(r.get(5, "")),
            "szb": to_num(r.get(6, "")),
            "tzf1": to_num(r.get(7, "")),
            "tzf2": to_num(r.get(8, "")),
            "tzf3": to_num(r.get(9, "")),
            "szh": to_num(r.get(10, "")),
        })
    return out


def parse_transport(rows: list[dict[int, str]]) -> list[dict]:
    out = []
    group = ""
    for r in rows:
        a = r.get(0, "").strip()
        b = r.get(1, "").strip()
        if not a or a.lower().startswith("annexe"):
            continue
        tarif = to_num(b)
        if tarif is None:
            group = a
            continue
        out.append({"group": group, "label": a, "tarif": tarif})
    return out


def parse_coefs(rows: list[dict[int, str]]) -> list[dict]:
    out = []
    for r in rows:
        label = r.get(0, "")
        val = to_num(r.get(1, ""))
        if not label or val is None:
            continue
        out.append({"label": label, "value": val})
    return out


def parse_pts(rows: list[dict[int, str]]) -> list[dict]:
    out = []
    pending_name = None
    for r in rows:
        a = r.get(0, "").strip()
        b = r.get(1, "").strip()
        c = r.get(2, "").strip()
        if a.lower().startswith("annexe") or a == "" and b.lower().startswith("unité"):
            continue
        val = to_num(c)
        if a:
            pending_name = a
        if pending_name and val is not None:
            out.append({"name": pending_name, "amount": val})
            pending_name = None
    return out


def main() -> None:
    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with zipfile.ZipFile(XLSX_PATH, "r") as zf:
        shared: list[str] = []
        if "xl/sharedStrings.xml" in zf.namelist():
            sst = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in sst.findall(f"{NS_MAIN}si"):
                shared.append("".join(t.text or "" for t in si.iter(f"{NS_MAIN}t")))
        rels_root = ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
        rel_map = {rel.attrib["Id"]: rel.attrib["Target"].lstrip("/") for rel in rels_root}

        daf = parse_gmt_rows(read_sheet_rows(zf, shared, rel_map, "Tarifs GMT - DAF"))
        oqn = parse_gmt_rows(read_sheet_rows(zf, shared, rel_map, "Tarifs GMT - OQN"))
        trans_daf = parse_transport(read_sheet_rows(zf, shared, rel_map, "Suppl. transport - DAF"))
        trans_oqn = parse_transport(read_sheet_rows(zf, shared, rel_map, "Suppl. transport - OQN"))
        coef_geo = parse_coefs(read_sheet_rows(zf, shared, rel_map, "coef geo"))
        coef_segur = parse_coefs(read_sheet_rows(zf, shared, rel_map, "coef SEGUR"))
        pts = parse_pts(read_sheet_rows(zf, shared, rel_map, "PTS"))

    payload = {
        "year": 2026,
        "source": "Financement/latest/financement_smr_annexes_tarifaires.xlsx",
        "daf": daf,
        "oqn": oqn,
        "transportDaf": trans_daf,
        "transportOqn": trans_oqn,
        "coefGeo": coef_geo,
        "coefSegur": coef_segur,
        "pts": pts,
    }
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))

    kb = os.path.getsize(OUT_PATH) / 1024
    print(f"DAF GMT: {len(daf)} | OQN GMT: {len(oqn)}")
    print(f"Transport DAF: {len(trans_daf)} | OQN: {len(trans_oqn)}")
    print(f"Coef geo: {len(coef_geo)} | Coef SEGUR: {len(coef_segur)} | PTS: {len(pts)}")
    print(f"Written {OUT_PATH} ({kb:.1f} KB)")


if __name__ == "__main__":
    main()
