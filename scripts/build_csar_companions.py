"""Génère les versions compagnon ouvertes (JSON / TXT UTF-8) des référentiels
CSARR et CSAR classés dans data/input/CSARR-CSAR/, met à jour
data/input/CSARR-CSAR/latest/, et produit data/generated/csar_history.json
(diff multi-versions pour le sous-onglet Historique de CSAR(R)).

Sources : uniquement la bibliothèque standard Python + Ghostscript (gs) pour les PDFs.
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
import zlib
from collections import defaultdict
from datetime import date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSAR_DIR = os.path.join(ROOT, "data", "input", "CSARR-CSAR")
LATEST_DIR = os.path.join(CSAR_DIR, "latest")
GEN_DIR = os.path.join(ROOT, "data", "generated")

NS_MAIN = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
NS_REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
COL_RE = re.compile(r"^([A-Z]+)")
CSAR_CODE_RE = re.compile(r"^\d{2}[A-Z]\d{2}$")
CSARR_CODE_RE = re.compile(r"^[A-Z]{3}\+\d{3}$")


def norm_txt(s: str) -> str:
    s = (s or "").replace("’", "'").replace("‘", "'").replace("\xa0", " ")
    return re.sub(r"\s+", " ", s).strip()


def clean_cell(val: str) -> str:
    val = val.replace("_x001A_", "’")
    val = re.sub(r"_x00[0-1][0-9A-Fa-f]_", "", val)
    return val.replace("\xa0", " ").strip()


def list_xlsx_sheets(path: str) -> list[tuple[str, str]]:
    with zipfile.ZipFile(path, "r") as zf:
        rels = ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
        rmap = {r.attrib["Id"]: r.attrib["Target"].lstrip("/") for r in rels}
        wb = ET.fromstring(zf.read("xl/workbook.xml"))
        out: list[tuple[str, str]] = []
        for sh in wb.iter(f"{NS_MAIN}sheet"):
            name = sh.attrib.get("name", "")
            rid = sh.attrib[f"{NS_REL}id"]
            tgt = rmap[rid]
            if not tgt.startswith("xl/"):
                tgt = "xl/" + tgt
            out.append((name, tgt))
        return out


def read_xlsx_all_sheets(path: str) -> dict[str, list[list[str]]]:
    """Lit tous les onglets non vides d'un .xlsx en ignorant les lignes vides."""
    result: dict[str, list[list[str]]] = {}
    with zipfile.ZipFile(path, "r") as zf:
        shared: list[str] = []
        if "xl/sharedStrings.xml" in zf.namelist():
            sst = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in sst.findall(f"{NS_MAIN}si"):
                shared.append("".join(t.text or "" for t in si.iter(f"{NS_MAIN}t")))
        for name, target in list_xlsx_sheets(path):
            rows: list[list[str]] = []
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
                        val = clean_cell(val)
                        if val:
                            row_map[col_idx] = val
                    if row_map:
                        max_col = max(row_map.keys())
                        rows.append([row_map.get(i, "") for i in range(max_col + 1)])
                    elem.clear()
            result[name] = rows
    return result


def write_xlsx_companion_json(xlsx_path: str, json_path: str, force: bool = False) -> dict:
    """Exporte un classeur .xlsx en fichier compagnon JSON UTF-8 compact et structuré."""
    if not force and os.path.exists(json_path) and os.path.getmtime(json_path) >= os.path.getmtime(xlsx_path):
        with open(json_path, "r", encoding="utf-8") as f:
            meta = json.load(f)
        return {
            "source": os.path.relpath(xlsx_path, ROOT).replace("\\", "/"),
            "companion": os.path.relpath(json_path, ROOT).replace("\\", "/"),
            "sheets": {k: v.get("rowCount", 0) for k, v in meta.get("sheets", {}).items()},
            "sizeKB": round(os.path.getsize(json_path) / 1024, 1),
        }

    sheets = read_xlsx_all_sheets(xlsx_path)
    out_sheets: dict[str, dict] = {}
    counts: dict[str, int] = {}
    for sname, rows in sheets.items():
        if not rows:
            continue
        out_sheets[sname] = {
            "rowCount": len(rows),
            "columns": rows[0],
            "rows": rows[1:],
        }
        counts[sname] = len(rows)

    payload = {
        "sourceFile": os.path.relpath(xlsx_path, ROOT).replace("\\", "/"),
        "generatedAt": date.today().isoformat(),
        "format": "json-companion-v1",
        "sheets": out_sheets,
    }
    os.makedirs(os.path.dirname(json_path), exist_ok=True)
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    size_kb = round(os.path.getsize(json_path) / 1024, 1)
    print(f"Companion JSON: {os.path.relpath(json_path, ROOT)} ({size_kb:.1f} KB, {len(out_sheets)} onglets)")
    return {
        "source": os.path.relpath(xlsx_path, ROOT).replace("\\", "/"),
        "companion": os.path.relpath(json_path, ROOT).replace("\\", "/"),
        "sheets": counts,
        "sizeKB": size_kb,
    }


def extract_pdf_text_fallback(pdf_path: str) -> str:
    """Fallback pure-Python FlateDecode (utile si une police intégrée bloque gs)."""
    data = open(pdf_path, "rb").read()
    blocks: list[str] = []
    for m in re.finditer(rb"stream\r?\n(.*?)\r?\nendstream", data, re.S):
        try:
            dec = zlib.decompress(m.group(1))
        except Exception:
            continue
        if b"BT" not in dec:
            continue
        parts: list[str] = []
        for tok in re.finditer(rb"\[((?:[^\]\\]|\\.)*)\]\s*TJ|\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj", dec, re.S):
            if tok.group(1) is not None:
                s = b"".join(re.findall(rb"\(([^()\\]*(?:\\.[^()\\]*)*)\)", tok.group(1)))
            else:
                s = tok.group(2)
            s = re.sub(rb"\\([()\\])", rb"\1", s)
            s = re.sub(rb"\\([0-7]{1,3})", lambda mm: bytes([int(mm.group(1), 8)]), s)
            t = s.decode("cp1252", errors="replace")
            if t.strip() and t.strip() != "fr-FR":
                parts.append(t)
        line = re.sub(r"\s+", " ", "".join(parts)).strip()
        if line:
            blocks.append(line)
    return "\n\n".join(blocks)


def extract_pdf_to_txt(pdf_path: str, txt_path: str, force: bool = False) -> dict:
    """Extrait le texte UTF-8 d'un PDF via Ghostscript (gs -sDEVICE=txtwrite), avec fallback FlateDecode."""
    if not force and os.path.exists(txt_path) and os.path.getmtime(txt_path) >= os.path.getmtime(pdf_path):
        size_kb = round(os.path.getsize(txt_path) / 1024, 1)
        if size_kb >= 5.0 or os.path.getsize(pdf_path) < 200 * 1024:
            return {
                "source": os.path.relpath(pdf_path, ROOT).replace("\\", "/"),
                "companion": os.path.relpath(txt_path, ROOT).replace("\\", "/"),
                "sizeKB": size_kb,
            }

    gs = shutil.which("gs")
    gs_ok = False
    if gs:
        cmd = [
            gs,
            "-q",
            "-dNOPAUSE",
            "-dBATCH",
            "-sDEVICE=txtwrite",
            f"-sOutputFile={txt_path}",
            pdf_path,
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        gs_ok = res.returncode == 0 and os.path.exists(txt_path)

    gs_bytes = os.path.getsize(txt_path) if gs_ok else 0
    if not gs_ok or (os.path.getsize(pdf_path) >= 200 * 1024 and gs_bytes < 30 * 1024):
        fb = extract_pdf_text_fallback(pdf_path)
        if len(fb.encode("utf-8")) > gs_bytes:
            with open(txt_path, "w", encoding="utf-8") as f:
                f.write(fb)
            print(f"Companion TXT (FlateDecode fallback): {os.path.relpath(txt_path, ROOT)} ({len(fb.encode('utf-8'))/1024:.1f} KB)")
        elif not gs_ok:
            raise RuntimeError(f"Échec extraction texte sur {pdf_path}")
    else:
        print(f"Companion TXT: {os.path.relpath(txt_path, ROOT)} ({gs_bytes/1024:.1f} KB)")

    size_kb = round(os.path.getsize(txt_path) / 1024, 1)
    return {
        "source": os.path.relpath(pdf_path, ROOT).replace("\\", "/"),
        "companion": os.path.relpath(txt_path, ROOT).replace("\\", "/"),
        "sizeKB": size_kb,
    }


def parse_code_list(raw: str) -> list[str]:
    if not raw:
        return []
    return sorted(
        set(
            tok.upper()
            for tok in re.split(r"[,;\s]+", raw.replace("\xa0", " "))
            if CSAR_CODE_RE.match(tok.upper())
        )
    )


def load_csar_snapshot(xlsx_path: str, sh_actes: str, sh_tc: str, sh_inter: str, sh_mod: str, sh_excl: str | None = None) -> dict:
    sheets = read_xlsx_all_sheets(xlsx_path)

    acts: dict[str, dict] = {}
    for r in sheets.get(sh_actes, [])[1:]:
        if not r:
            continue
        code = r[0].upper()
        if not CSAR_CODE_RE.match(code):
            continue
        acts[code] = {
            "code": code,
            "chapter": code[:2],
            "label": r[1] if len(r) > 1 else "",
            "related": parse_code_list(r[2] if len(r) > 2 else ""),
        }

    inter_labels: dict[str, str] = {}
    inter_by_code: dict[str, set[str]] = defaultdict(set)
    for r in sheets.get(sh_inter, [])[1:]:
        if len(r) < 5 or not r[0] or not r[2]:
            continue
        code = r[0].upper()
        if not CSAR_CODE_RE.match(code):
            continue
        ic = r[2].strip()
        ilab = r[3].strip()
        if ic and ilab:
            inter_labels[ic] = ilab
        if r[4].strip() == "1":
            inter_by_code[code].add(ic)

    mod_rows = sheets.get(sh_mod, [])
    mods_by_code: dict[str, dict[str, bool | None]] = {}
    mod_keys_present: set[str] = set()
    if mod_rows:
        mhdr = [norm_txt(x).lower() for x in mod_rows[0]]
        col_idx = {h: i for i, h in enumerate(mhdr) if h}
        for mk in ("temps", "l1", "l2", "l3", "coll", "pp", "qm", "qi", "qf", "qs", "qq", "qc"):
            if mk in col_idx:
                mod_keys_present.add(mk)
        for r in mod_rows[1:]:
            if not r:
                continue
            code = r[0].upper()
            if not CSAR_CODE_RE.match(code):
                continue
            rec: dict[str, bool | None] = {}
            for mk in ("temps", "l1", "l2", "l3", "coll", "pp", "qm", "qi", "qf", "qs", "qq", "qc"):
                if mk not in col_idx:
                    rec[mk] = None
                else:
                    idx = col_idx[mk]
                    rec[mk] = len(r) > idx and r[idx].strip().lower() == "oui"
            mods_by_code[code] = rec

    tc_pairs: set[tuple[str, str]] = set()
    for r in sheets.get(sh_tc, [])[1:]:
        if len(r) >= 3 and r[0] and r[2]:
            c_csarr = r[0].upper()
            c_csar = r[2].upper()
            if CSARR_CODE_RE.match(c_csarr) and CSAR_CODE_RE.match(c_csar):
                tc_pairs.add((c_csarr, c_csar))

    # transcodage_modulateurs (2025 v1 = 4 cols sans Type ; 2025 v2 / 2027 = 5 cols avec Type)
    tc_mods: dict[tuple[str, str], dict] = {}
    tc_mod_sheet = sheets.get("transcodage_modulateurs", [])
    if tc_mod_sheet:
        hdr0 = tc_mod_sheet[0][0].strip().lower() if tc_mod_sheet[0] else ""
        has_type_col = "type" in hdr0
        for r in tc_mod_sheet[1:]:
            if not r:
                continue
            if has_type_col:
                mtype = r[0] if len(r) > 0 else ""
                csarr_c = r[1] if len(r) > 1 else ""
                csarr_l = r[2] if len(r) > 2 else ""
                csar_c = r[3] if len(r) > 3 else ""
                csar_l = r[4] if len(r) > 4 else ""
            else:
                mtype = ""
                csarr_c = r[0] if len(r) > 0 else ""
                csarr_l = r[1] if len(r) > 1 else ""
                csar_c = r[2] if len(r) > 2 else ""
                csar_l = r[3] if len(r) > 3 else ""
            if not csarr_c.strip() and not csar_c.strip():
                continue
            key = (csarr_c.strip().upper(), csar_c.strip().upper())
            tc_mods[key] = {
                "type": mtype.strip(),
                "csarrCode": csarr_c.strip(),
                "csarrLabel": csarr_l.strip(),
                "csarCode": csar_c.strip(),
                "csarLabel": csar_l.strip(),
            }

    exclusions: dict[str, list[str]] = {}
    if sh_excl and sh_excl in sheets:
        for r in sheets[sh_excl][1:]:
            if len(r) >= 4 and r[0] and r[3]:
                code = r[0].upper()
                if CSAR_CODE_RE.match(code):
                    exclusions[code] = parse_code_list(r[3])

    return {
        "acts": acts,
        "interLabels": inter_labels,
        "interByCode": {k: sorted(v, key=lambda x: (int(x) if x.isdigit() else 999, x)) for k, v in inter_by_code.items()},
        "modsByCode": mods_by_code,
        "modKeysPresent": sorted(mod_keys_present),
        "tcPairs": tc_pairs,
        "tcMods": tc_mods,
        "exclusions": exclusions,
    }


MOD_DISPLAY: dict[str, str] = {
    "temps": "Temps",
    "l1": "L1",
    "l2": "L2",
    "l3": "L3",
    "coll": "Coll",
    "pp": "PP",
    "qm": "QM",
    "qi": "QI",
    "qf": "QF",
    "qs": "QS",
    "qq": "QQ",
    "qc": "QC",
}


def diff_csar(
    tr_id: str,
    from_label: str,
    to_label: str,
    src_desc: str,
    method_note: str,
    snap_a: dict,
    snap_b: dict,
    official_notes: list[dict],
) -> dict:
    a_acts, b_acts = snap_a["acts"], snap_b["acts"]
    inter_labels = {**snap_a["interLabels"], **snap_b["interLabels"]}

    added = []
    for code in sorted(set(b_acts) - set(a_acts)):
        added.append({
            "code": code,
            "chapter": code[:2],
            "label": b_acts[code]["label"],
        })

    removed = []
    for code in sorted(set(a_acts) - set(b_acts)):
        removed.append({
            "code": code,
            "chapter": code[:2],
            "label": a_acts[code]["label"],
        })

    label_changed = []
    related_changed = []
    intervenant_changed = []
    mod_changed = []

    common = sorted(set(a_acts) & set(b_acts))
    for code in common:
        la, lb = a_acts[code]["label"], b_acts[code]["label"]
        if norm_txt(la) != norm_txt(lb):
            label_changed.append({
                "code": code,
                "chapter": code[:2],
                "before": la,
                "after": lb,
            })

        ra, rb = set(a_acts[code]["related"]), set(b_acts[code]["related"])
        if ra != rb:
            related_changed.append({
                "code": code,
                "chapter": code[:2],
                "label": lb,
                "added": sorted(rb - ra),
                "removed": sorted(ra - rb),
            })

        ia = set(snap_a["interByCode"].get(code, []))
        ib = set(snap_b["interByCode"].get(code, []))
        if ia != ib:
            add_i = sorted(ib - ia, key=lambda x: (int(x) if x.isdigit() else 999, x))
            rem_i = sorted(ia - ib, key=lambda x: (int(x) if x.isdigit() else 999, x))
            intervenant_changed.append({
                "code": code,
                "chapter": code[:2],
                "label": lb,
                "added": [{"code": ic, "label": inter_labels.get(ic, "")} for ic in add_i],
                "removed": [{"code": ic, "label": inter_labels.get(ic, "")} for ic in rem_i],
            })

        ma = snap_a["modsByCode"].get(code, {})
        mb = snap_b["modsByCode"].get(code, {})
        add_m = []
        rem_m = []
        for mk in ("temps", "l1", "l2", "l3", "coll", "pp", "qm", "qi", "qf", "qs", "qq", "qc"):
            va, vb = ma.get(mk), mb.get(mk)
            if va is None or vb is None:
                continue
            if not va and vb:
                add_m.append(MOD_DISPLAY[mk])
            elif va and not vb:
                rem_m.append(MOD_DISPLAY[mk])
        if add_m or rem_m:
            mod_changed.append({
                "code": code,
                "chapter": code[:2],
                "label": lb,
                "added": add_m,
                "removed": rem_m,
            })

    # Modulateurs transcodage diffs (ajout de nouvelles lignes de correspondance)
    tc_mod_added = []
    for key in sorted(set(snap_b["tcMods"]) - set(snap_a["tcMods"])):
        item = snap_b["tcMods"][key]
        tc_mod_added.append({
            "code": item["csarCode"] or item["csarrCode"],
            "chapter": "",
            "label": item["csarLabel"] or item["csarrLabel"],
            "detail": f"{item['type']} : {item['csarrCode'] or 'nouveau'} → {item['csarCode']}",
        })

    # Exclusions nouvellement formalisées en 2027
    validity_or_excl = []
    if not snap_a["exclusions"] and snap_b["exclusions"]:
        for code in sorted(snap_b["exclusions"]):
            validity_or_excl.append({
                "code": code,
                "chapter": code[:2],
                "label": b_acts.get(code, {}).get("label", ""),
                "after": ", ".join(snap_b["exclusions"][code]),
                "kind": "exclusion",
            })

    tc_added = len(snap_b["tcPairs"] - snap_a["tcPairs"])
    tc_removed = len(snap_a["tcPairs"] - snap_b["tcPairs"])

    return {
        "id": tr_id,
        "family": "csar",
        "fromLabel": from_label,
        "toLabel": to_label,
        "sourceComparison": src_desc,
        "methodNote": method_note,
        "summary": {
            "added": len(added),
            "removed": len(removed),
            "labelChanged": len(label_changed),
            "intervenantChanged": len(intervenant_changed),
            "modChanged": len(mod_changed),
            "relatedChanged": len(related_changed),
            "validityOrExclusion": len(validity_or_excl),
            "transcodageModAdded": len(tc_mod_added),
            "transcodagePairsDelta": tc_added + tc_removed,
        },
        "officialNotes": official_notes,
        "added": added,
        "removed": removed,
        "labelChanged": label_changed,
        "intervenantChanged": intervenant_changed,
        "modChanged": mod_changed,
        "relatedChanged": related_changed,
        "validityOrExclusion": validity_or_excl,
        "transcodageModAdded": tc_mod_added,
    }


def load_csarr_snapshot(xlsx_path: str, sheet_name: str) -> dict[str, dict]:
    rows = read_xlsx_all_sheets(xlsx_path).get(sheet_name, [])
    acts: dict[str, dict] = {}
    for r in rows[1:]:
        if len(r) < 10:
            continue
        code = r[2].strip().upper()
        if not CSARR_CODE_RE.match(code):
            continue
        tline = r[9].strip().upper()
        rec = acts.setdefault(code, {
            "code": code,
            "chapter": (r[1] if len(r) > 1 else "")[:2],
            "label": "",
            "fin": "",
            "debut": "",
            "actionN": "",
            "carac": "",
        })
        if tline == "L" and not rec["label"]:
            rec["label"] = r[3] if len(r) > 3 else ""
        if len(r) > 19 and r[19] and not rec["debut"]:
            rec["debut"] = r[19]
        if len(r) > 20 and r[20] and not rec["fin"]:
            rec["fin"] = r[20]
        if len(r) > 11 and r[11] and not rec["actionN"]:
            rec["actionN"] = r[11]
        if len(r) > 12 and r[12] and not rec["carac"]:
            rec["carac"] = r[12]
    return acts


def diff_csarr(
    tr_id: str,
    from_label: str,
    to_label: str,
    src_desc: str,
    method_note: str,
    snap_a: dict[str, dict],
    snap_b: dict[str, dict],
    official_notes: list[dict],
) -> dict:
    added = [
        {"code": c, "chapter": snap_b[c]["chapter"], "label": snap_b[c]["label"]}
        for c in sorted(set(snap_b) - set(snap_a))
    ]
    removed = [
        {"code": c, "chapter": snap_a[c]["chapter"], "label": snap_a[c]["label"]}
        for c in sorted(set(snap_a) - set(snap_b))
    ]
    label_changed = []
    validity_changed = []
    for c in sorted(set(snap_a) & set(snap_b)):
        la, lb = snap_a[c]["label"], snap_b[c]["label"]
        if norm_txt(la) != norm_txt(lb):
            label_changed.append({
                "code": c,
                "chapter": snap_b[c]["chapter"],
                "before": la,
                "after": lb,
            })
        fa, fb = snap_a[c]["fin"], snap_b[c]["fin"]
        if norm_txt(fa) != norm_txt(fb):
            validity_changed.append({
                "code": c,
                "chapter": snap_b[c]["chapter"],
                "label": lb,
                "before": fa or "Aucune fin de validité",
                "after": fb or "Aucune fin de validité",
                "kind": "fin_validite",
            })

    return {
        "id": tr_id,
        "family": "csarr",
        "fromLabel": from_label,
        "toLabel": to_label,
        "sourceComparison": src_desc,
        "methodNote": method_note,
        "summary": {
            "added": len(added),
            "removed": len(removed),
            "labelChanged": len(label_changed),
            "intervenantChanged": 0,
            "modChanged": 0,
            "relatedChanged": 0,
            "validityOrExclusion": len(validity_changed),
            "transcodageModAdded": 0,
            "transcodagePairsDelta": 0,
        },
        "officialNotes": official_notes,
        "added": added,
        "removed": removed,
        "labelChanged": label_changed,
        "intervenantChanged": [],
        "modChanged": [],
        "relatedChanged": [],
        "validityOrExclusion": validity_changed,
        "transcodageModAdded": [],
    }


def copy_to_latest() -> list[dict]:
    os.makedirs(LATEST_DIR, exist_ok=True)
    mapping = [
        ("2027/csar_2027_fichier_associe.xlsx", "csar_fichier_associe.xlsx", "CSAR 2027 — Fichier associé officiel"),
        ("2027/csar_2027_fichier_associe.json", "csar_fichier_associe.json", "CSAR 2027 — Compagnon JSON"),
        ("2027/csar_2027_guide_provisoire_v1.pdf", "csar_guide.pdf", "CSAR 2027 — Guide provisoire V1"),
        ("2027/csar_2027_guide_provisoire_v1.txt", "csar_guide.txt", "CSAR 2027 — Guide provisoire V1 (texte UTF-8)"),
        ("2027/csar_2027_memo_complet_tous_metiers.pdf", "csar_memo_complet_tous_metiers.pdf", "CSAR 2027 — Mémo complet tous métiers"),
        ("2027/csar_2027_memo_complet_tous_metiers.txt", "csar_memo_complet_tous_metiers.txt", "CSAR 2027 — Mémo complet tous métiers (texte UTF-8)"),
        ("2026/csar_2026_actes_ponderations_transcodage.xlsx", "csar_actes_ponderations_transcodage.xlsx", "Transcodage 2026 — Pondérations indicatives CSAR"),
        ("2026/csar_2026_actes_ponderations_transcodage.json", "csar_actes_ponderations_transcodage.json", "Transcodage 2026 — Pondérations (JSON)"),
        ("2026/csar_2026_actes_listes_spe_transcodage.xlsx", "csar_actes_listes_spe_transcodage.xlsx", "Transcodage 2026 — Actes spécialisés GN"),
        ("2026/csar_2026_actes_listes_spe_transcodage.json", "csar_actes_listes_spe_transcodage.json", "Transcodage 2026 — Actes spécialisés GN (JSON)"),
        ("2026/csar_2026_infos_provisoire.xlsx", "csar_infos.xlsx", "Provisoire 2026 — Détail transcodage CSARR→CSAR & pondérations modulateurs"),
        ("2026/csar_2026_infos_provisoire.json", "csar_infos.json", "Provisoire 2026 — Infos CSAR (JSON)"),
        ("2027/csarr_2027_fichier_complementaire.xlsx", "csarr_fichier_complementaire.xlsx", "CSARR 2027 — Fichier complémentaire officiel"),
        ("2027/csarr_2027_fichier_complementaire.json", "csarr_fichier_complementaire.json", "CSARR 2027 — Fichier complémentaire (JSON)"),
    ]
    entries = []
    for src_rel, dst_name, role in mapping:
        src = os.path.join(CSAR_DIR, src_rel)
        dst = os.path.join(LATEST_DIR, dst_name)
        if not os.path.exists(src):
            raise FileNotFoundError(f"Fichier source manquant pour latest/: {src}")
        shutil.copy2(src, dst)
        entries.append({
            "latestFile": f"data/input/CSARR-CSAR/latest/{dst_name}",
            "sourceArchive": f"data/input/CSARR-CSAR/{src_rel}",
            "role": role,
            "sizeKB": round(os.path.getsize(dst) / 1024, 1),
        })
    return entries


def write_latest_docs(latest_entries: list[dict], fiches_count: int) -> None:
    manifest = {
        "generatedAt": date.today().isoformat(),
        "directory": "data/input/CSARR-CSAR",
        "activeVersions": {
            "csar": "2027",
            "csarGuide": "2027 (provisoire V1)",
            "csarr": "2027",
            "transcodage": "2026",
            "fichesMetiersCount": fiches_count,
        },
        "files": latest_entries,
    }
    with open(os.path.join(LATEST_DIR, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    lines = [
        "# Référentiels CSARR / CSAR — Archive structurée",
        "",
        "Ce dossier centralise l'ensemble des versions archivées du CSARR et du CSAR, leurs compagnons ouverts (JSON / TXT UTF-8) et un point d'entrée unique `latest/` utilisé par les scripts de génération.",
        "",
        "## Arborescence",
        "- `2025/` : CSAR 2025 v1 (février), CSAR 2025 v2 (avril), CSARR 2025 (fichier complémentaire + liste analytique `.xls`).",
        "- `2026/` : Guide CSAR 2026 v1, tables de transcodage/pondérations 2026, copie de `CSAR_infos.xlsx` (provisoire 05/01/2026), CSARR 2026 (fichier complémentaire + PDF provisoire).",
        f"- `2027/` : CSAR 2027 (fichier associé officiel, guide provisoire V1, mémo tous métiers), CSARR 2027 (fichier complémentaire), et `fiches_metiers/` ({fiches_count} fiches PDF par profession).",
        "- `latest/` : Copies des dernières versions actives utilisées par `scripts/build_pmsi_extras.py` (référencées dans `manifest.json`).",
        "",
        "## Régénération",
        "```bash",
        "python3 scripts/build_csar_companions.py",
        "python3 scripts/build_pmsi_extras.py",
        "```",
        "",
    ]
    with open(os.path.join(LATEST_DIR, "README.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines))


def main() -> None:
    force = "--force" in sys.argv
    with_fiches = "--with-fiches" in sys.argv

    # 1. Compagnons JSON pour tous les classeurs .xlsx
    xlsx_targets = [
        "2025/csar_2025_v1_fichier_associe.xlsx",
        "2025/csar_2025_v2_fichier_associe.xlsx",
        "2025/csarr_2025_fichier_complementaire.xlsx",
        "2026/csar_2026_actes_ponderations_transcodage.xlsx",
        "2026/csar_2026_actes_listes_spe_transcodage.xlsx",
        "2026/csar_2026_infos_provisoire.xlsx",
        "2026/csarr_2026_fichier_complementaire.xlsx",
        "2027/csar_2027_fichier_associe.xlsx",
        "2027/csarr_2027_fichier_complementaire.xlsx",
    ]
    for rel in xlsx_targets:
        xp = os.path.join(CSAR_DIR, rel)
        jp = os.path.splitext(xp)[0] + ".json"
        write_xlsx_companion_json(xp, jp, force=force)

    # 2. Compagnons TXT UTF-8 pour les guides & mémos PDF
    pdf_targets = [
        "2025/csar_2025_v1_guide.pdf",
        "2025/csar_2025_v2_guide.pdf",
        "2026/csar_2026_guide_v1.pdf",
        "2026/csarr_2026_version_provisoire.pdf",
        "2027/csar_2027_guide_provisoire_v1.pdf",
        "2027/csar_2027_memo_complet_tous_metiers.pdf",
    ]
    if with_fiches:
        fiches_dir = os.path.join(CSAR_DIR, "2027", "fiches_metiers")
        for fn in sorted(os.listdir(fiches_dir)):
            if fn.endswith(".pdf"):
                pdf_targets.append(f"2027/fiches_metiers/{fn}")
    for rel in pdf_targets:
        pp = os.path.join(CSAR_DIR, rel)
        tp = os.path.splitext(pp)[0] + ".txt"
        extract_pdf_to_txt(pp, tp, force=force)

    fiches_dir = os.path.join(CSAR_DIR, "2027", "fiches_metiers")
    fiches_count = len([f for f in os.listdir(fiches_dir) if f.endswith(".pdf")]) if os.path.isdir(fiches_dir) else 0

    # 3. Copier vers latest/ + manifest + README
    latest_entries = copy_to_latest()
    write_latest_docs(latest_entries, fiches_count)

    # 4. Calculer les diffs multi-versions
    snap_csar_25v1 = load_csar_snapshot(
        os.path.join(CSAR_DIR, "2025/csar_2025_v1_fichier_associe.xlsx"),
        "actes CSAR",
        "TAC",
        "inter_actes",
        "eligibilite_modulateur_modalite",
    )
    snap_csar_25v2 = load_csar_snapshot(
        os.path.join(CSAR_DIR, "2025/csar_2025_v2_fichier_associe.xlsx"),
        "actes_CSAR",
        "transcodage_CSARR_CSAR",
        "inter_actes",
        "mod_listes",
    )
    snap_csar_27 = load_csar_snapshot(
        os.path.join(CSAR_DIR, "2027/csar_2027_fichier_associe.xlsx"),
        "actes",
        "transcodage_CSARR_CSAR",
        "inter_actes",
        "mod_listes",
        sh_excl="actes_exclusions",
    )

    snap_csarr_25 = load_csarr_snapshot(
        os.path.join(CSAR_DIR, "2025/csarr_2025_fichier_complementaire.xlsx"),
        "CSARR_2025_avec_infos",
    )
    snap_csarr_26 = load_csarr_snapshot(
        os.path.join(CSAR_DIR, "2026/csarr_2026_fichier_complementaire.xlsx"),
        "CSARR_2026_avec_infos",
    )
    snap_csarr_27 = load_csarr_snapshot(
        os.path.join(CSAR_DIR, "2027/csarr_2027_fichier_complementaire.xlsx"),
        "CSARR_2027_avec_infos",
    )

    tr_csar_25v2_27 = diff_csar(
        "csar-2025v2-2027",
        "CSAR 2025 v2",
        "CSAR 2027",
        "csar_2025_v2_fichier_associe.xlsx (avril 2025) → csar_2027_fichier_associe.xlsx",
        "Comparaison directe des onglets actes, inter_actes, mod_listes, transcodage_CSARR_CSAR et transcodage_modulateurs. La colonne « pp » absente de la v2 2025 est exclue du diff pour éviter tout faux positif. Les tables def_acte_CSAR et actes_exclusions apparaissent en 2027.",
        snap_csar_25v2,
        snap_csar_27,
        [
            {
                "title": "Évolutions officielles CSAR 2027 (Notice technique ATIH-274-8-2026 & fichier associé v2027)",
                "items": [
                    "146 actes conservés (aucun ajout ni retrait de code) et 521 correspondances uniques CSARR → CSAR inchangées.",
                    "14 actes évoluent sur les intervenants attendus : élargissement des actes collectifs/transversaux (01S12, 02S09, 10S04, 11S06, 11S13), ajout du neuropsychologue (05E02, 05S02, 11E10, 11E12, 11E13), ajustements appareillage (09M04, 09M05, 09S02) et 11P02.",
                    "Nouvelle table officielle actes_exclusions formalisant les non-cumuls sur 10 actes (familles 07S et 10S).",
                    "Normalisation typographique des seuils de temps (T0 à T4) en notation mathématique et ajout des définitions/descriptions CIF complètes (def_acte_CSAR).",
                ],
            },
            {
                "title": "Calendrier de transition CSARR → CSAR",
                "items": [
                    "1er janvier 2027 : le CSAR devient la nomenclature de référence SMR.",
                    "Jusqu'au 27 juin 2027 : période dérogatoire autorisant encore la saisie CSARR dans les RHS.",
                    "À partir du 28 juin 2027 : tout acte CSARR entraîne une erreur bloquante CM 90 / GMT 9999.",
                ],
            },
        ],
    )

    tr_csar_25v1_25v2 = diff_csar(
        "csar-2025v1-2025v2",
        "CSAR 2025 v1",
        "CSAR 2025 v2",
        "csar_2025_v1_fichier_associe.xlsx (20 fév. 2025) → csar_2025_v2_fichier_associe.xlsx (avril 2025)",
        "Comparaison directe des onglets actes, eligibilite_modulateur_modalite / mod_listes, TAC / transcodage_CSARR_CSAR, inter_actes et transcodage_modulateurs. La colonne « pp » absente de la v2 est ignorée pour éviter les faux positifs.",
        snap_csar_25v1,
        snap_csar_25v2,
        [
            {
                "title": "Ajustements de la version n°2 (avril 2025)",
                "items": [
                    "Correction orthographique de 5 libellés d'actes (02E05 « goût », 07E01/07S01/07S02/07S03 « ostéo-articulaires »).",
                    "Révision de l'éligibilité aux modulateurs/modalités (L1, L2, L3, QM, QI, QS, QC, Temps, coll) sur 21 actes.",
                    "Ajout du lien croisé d'actes apparentés entre 01S09 et 11S12.",
                    "Intégration des 6 lignes de modulateurs de temps (vide, T0 à T4) dans transcodage_modulateurs.",
                ],
            }
        ],
    )

    tr_csarr_26_27 = diff_csarr(
        "csarr-2026-2027",
        "CSARR 2026",
        "CSARR 2027",
        "csarr_2026_fichier_complementaire.xlsx → csarr_2027_fichier_complementaire.xlsx",
        "Comparaison des 512 actes CSARR (lignes principales TypeLigne = L) et des colonnes de dates de validité. Aucun libellé ni acte ajouté/retiré.",
        snap_csarr_26,
        snap_csarr_27,
        [
            {
                "title": "Extinction programmée du CSARR en 2027",
                "items": [
                    "511 actes sur 512 reçoivent la mention officielle de fin de validité « Version 2027 ; 01/07/2027 ».",
                    "Seul l'acte ZGQ+286 ne comporte pas cette date dans la colonne Fin de validité du fichier source 2027.",
                ],
            }
        ],
    )

    tr_csarr_25_26 = diff_csarr(
        "csarr-2025-2026",
        "CSARR 2025",
        "CSARR 2026",
        "csarr_2025_fichier_complementaire.xlsx → csarr_2026_fichier_complementaire.xlsx",
        "Comparaison intégrale des 512 actes CSARR (codes, libellés et dates de validité) entre les éditions 2025 et 2026.",
        snap_csarr_25,
        snap_csarr_26,
        [
            {
                "title": "Stabilité de la nomenclature CSARR 2025 → 2026",
                "items": [
                    "Les 512 actes actifs et 117 codes supprimés historiques sont strictement identiques entre 2025 et 2026.",
                ],
            }
        ],
    )

    history = {
        "generatedAt": date.today().isoformat(),
        "directory": "data/input/CSARR-CSAR/",
        "versions": [
            {
                "id": "csar-2025-v1",
                "family": "csar",
                "label": "CSAR 2025 v1",
                "date": "20/02/2025",
                "format": "XLSX + JSON + Guide PDF/TXT",
                "count": len(snap_csar_25v1["acts"]),
            },
            {
                "id": "csar-2025-v2",
                "family": "csar",
                "label": "CSAR 2025 v2",
                "date": "04/2025",
                "format": "XLSX + JSON + Guide PDF/TXT",
                "count": len(snap_csar_25v2["acts"]),
            },
            {
                "id": "csar-2026-prov",
                "family": "csar",
                "label": "CSAR 2026",
                "date": "01/2026",
                "format": "Transcodage XLSX/JSON + Guide PDF/TXT",
                "count": len(snap_csar_25v2["acts"]),
            },
            {
                "id": "csar-2027",
                "family": "csar",
                "label": "CSAR 2027",
                "date": "2027 (prov. V1)",
                "format": f"XLSX + JSON + Guide + Mémo + {fiches_count} fiches métiers",
                "count": len(snap_csar_27["acts"]),
            },
            {
                "id": "csarr-2025",
                "family": "csarr",
                "label": "CSARR 2025",
                "date": "2025",
                "format": "XLSX + JSON + Liste analytique XLS",
                "count": len(snap_csarr_25),
            },
            {
                "id": "csarr-2026",
                "family": "csarr",
                "label": "CSARR 2026",
                "date": "2026 (prov.)",
                "format": "XLSX + JSON + PDF/TXT",
                "count": len(snap_csarr_26),
            },
            {
                "id": "csarr-2027",
                "family": "csarr",
                "label": "CSARR 2027",
                "date": "2027",
                "format": "XLSX + JSON (fin 01/07/2027)",
                "count": len(snap_csarr_27),
            },
        ],
        "transitions": [
            tr_csar_25v2_27,
            tr_csar_25v1_25v2,
            tr_csarr_26_27,
            tr_csarr_25_26,
        ],
    }

    os.makedirs(GEN_DIR, exist_ok=True)
    out_path = os.path.join(GEN_DIR, "csar_history.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(history, f, ensure_ascii=False, separators=(",", ":"))
    kb = os.path.getsize(out_path) / 1024
    print(f"Written csar_history.json: {kb:.1f} KB")
    for tr in history["transitions"]:
        print(f"  [{tr['id']}] {tr['summary']}")


if __name__ == "__main__":
    main()
