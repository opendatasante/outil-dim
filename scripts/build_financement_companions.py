"""Génère les versions compagnon ouvertes (JSON / TXT UTF-8) des documents de
financement classés dans data/input/Financement/, met à jour
data/input/Financement/latest/ (manifest.json + README.md), et produit
data/generated/financement_history.json (diff multi-versions par secteur DAF / OQN
pour le sous-onglet Historique de GME / GMT).

Dépendances : uniquement stdlib Python + Ghostscript (gs) pour l'extraction PDF.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import statistics
import subprocess
import tempfile
import xml.etree.ElementTree as ET
import zipfile
from datetime import date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIN_DIR = os.path.join(ROOT, "data", "input", "Financement")
LATEST_DIR = os.path.join(FIN_DIR, "latest")
GEN_DIR = os.path.join(ROOT, "data", "generated")

NS_MAIN = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
NS_REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
COL_RE = re.compile(r"^([A-Z]+)")

TARIF_FIELDS = ("dzf", "fzf", "tzb", "szb", "tzf1", "tzf2", "tzf3", "szh")


def clean_str(val: str) -> str:
    return re.sub(r"\s+", " ", (val or "").replace("\xa0", " ")).strip()


def norm_label_cmp(val: str) -> str:
    """Normalise apostrophes/tirets/espaces pour éviter les faux diffs d'encodage."""
    s = clean_str(val).lower()
    s = s.replace("l-exclusion", "lexclusion").replace("l'exclusion", "lexclusion").replace("l’exclusion", "lexclusion")
    s = s.replace("d-", "d").replace("l-", "l").replace("'", "").replace("’", "")
    s = re.sub(r"[-–—]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def to_num(val: str) -> float | None:
    if not val or val.strip() in {".", "-"}:
        return None
    cleaned = val.replace(" ", "").replace("\xa0", "").replace(",", ".")
    try:
        return round(float(cleaned), 4)
    except ValueError:
        return None


def read_sheet_rows(zf: zipfile.ZipFile, shared: list[str], rel_map: dict[str, str], sheet_name: str) -> list[dict[int, str]] | None:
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
        return None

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
                row[col_idx] = clean_str(val)
            if any(row.values()):
                rows.append(row)
            elem.clear()
    return rows


def parse_gmt_rows(rows: list[dict[int, str]] | None) -> list[dict]:
    if not rows:
        return []
    out: list[dict] = []
    for r in rows:
        gmt = r.get(0, "")
        gme = r.get(1, "")
        if not re.match(r"^\d{3,4}$", gmt) or not re.match(r"^[0-9A-Z]{6,8}$", gme):
            continue
        out.append({
            "gmt": gmt.zfill(4),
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


def parse_transport(rows: list[dict[int, str]] | None) -> list[dict]:
    if not rows:
        return []
    out: list[dict] = []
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


def parse_coefs(rows: list[dict[int, str]] | None) -> list[dict]:
    if not rows:
        return []
    out: list[dict] = []
    for r in rows:
        label = r.get(0, "")
        val = to_num(r.get(1, ""))
        if not label or val is None:
            continue
        out.append({"label": label, "value": val})
    return out


def parse_pts(rows: list[dict[int, str]] | None) -> list[dict]:
    if not rows:
        return []
    out: list[dict] = []
    pending_name = None
    for r in rows:
        a = r.get(0, "").strip()
        b = r.get(1, "").strip()
        c = r.get(2, "").strip()
        if a.lower().startswith("annexe") or (a == "" and b.lower().startswith("unité")):
            continue
        val = to_num(c)
        if a:
            pending_name = a
        if pending_name and val is not None:
            out.append({"name": pending_name, "amount": val})
            pending_name = None
    return out


def parse_tarif_xlsx(xlsx_path: str, year: int) -> dict:
    with zipfile.ZipFile(xlsx_path, "r") as zf:
        shared: list[str] = []
        if "xl/sharedStrings.xml" in zf.namelist():
            sst = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in sst.findall(f"{NS_MAIN}si"):
                shared.append("".join(t.text or "" for t in si.iter(f"{NS_MAIN}t")))
        rels_root = ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
        rel_map = {rel.attrib["Id"]: rel.attrib["Target"].lstrip("/") for rel in rels_root}
        wb_root = ET.fromstring(zf.read("xl/workbook.xml"))
        sheet_names = [sh.attrib.get("name", "") for sh in wb_root.iter(f"{NS_MAIN}sheet")]

        return {
            "year": year,
            "source": os.path.relpath(xlsx_path, ROOT).replace("\\", "/"),
            "sheets": sheet_names,
            "daf": parse_gmt_rows(read_sheet_rows(zf, shared, rel_map, "Tarifs GMT - DAF")),
            "oqn": parse_gmt_rows(read_sheet_rows(zf, shared, rel_map, "Tarifs GMT - OQN")),
            "transportDaf": parse_transport(read_sheet_rows(zf, shared, rel_map, "Suppl. transport - DAF")),
            "transportOqn": parse_transport(read_sheet_rows(zf, shared, rel_map, "Suppl. transport - OQN")),
            "coefGeo": parse_coefs(read_sheet_rows(zf, shared, rel_map, "coef geo")),
            "coefReprise": parse_coefs(read_sheet_rows(zf, shared, rel_map, "coef reprise")),
            "coefSegur": parse_coefs(read_sheet_rows(zf, shared, rel_map, "coef SEGUR")),
            "pts": parse_pts(read_sheet_rows(zf, shared, rel_map, "PTS")),
        }


def extract_pdf_text(pdf_path: str) -> tuple[str, int, int]:
    """Retourne (texte UTF-8 nettoyé, nb pages heuristique, nb mots)."""
    raw = open(pdf_path, "rb").read()
    pages = len(re.findall(rb"/Type\s*/Page\b(?!s)", raw))
    with tempfile.TemporaryDirectory() as td:
        out_txt = os.path.join(td, "out.txt")
        subprocess.run(
            ["gs", "-q", "-dNOPAUSE", "-dBATCH", "-sDEVICE=txtwrite", f"-sOutputFile={out_txt}", pdf_path],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=90,
        )
        txt = open(out_txt, encoding="utf-8", errors="replace").read() if os.path.exists(out_txt) else ""
    lines = [re.sub(r"[ \t]+", " ", l).strip() for l in txt.splitlines()]
    cleaned = "\n".join(l for l in lines if l)
    words = len(re.findall(r"[A-Za-zÀ-ÿ]{3,}", cleaned))
    return cleaned, pages, words


def write_pdf_companion(pdf_path: str, meta_extra: dict) -> dict:
    base = os.path.splitext(pdf_path)[0]
    txt_path = base + ".txt"
    json_path = base + ".json"

    text, pages, words = extract_pdf_text(pdf_path)
    usable = words >= 150

    if usable:
        with open(txt_path, "w", encoding="utf-8") as f:
            f.write(text + "\n")
    else:
        # Ne pas laisser un .txt vide ou corrompu
        notice = (
            f"# Extraction texte non disponible automatiquement\n"
            f"# Document : {meta_extra.get('title', os.path.basename(pdf_path))}\n"
            f"# Motif : les polices intégrées du PDF source ne comportent pas de table ToUnicode exploitable par Ghostscript.\n"
            f"# Pages estimées : {pages}\n"
        )
        with open(txt_path, "w", encoding="utf-8") as f:
            f.write(notice)

    lines = [l for l in text.splitlines() if l.strip()] if usable else []
    headings = [
        l for l in lines
        if (re.match(r"^(ANNEXE\s+\d+|\d+\.\s+ANNEXE|\d+\.\d+\.)", l, re.I) and len(l) < 160)
    ][:80]

    payload = {
        **meta_extra,
        "source": os.path.relpath(pdf_path, ROOT).replace("\\", "/"),
        "txtCompanion": os.path.relpath(txt_path, ROOT).replace("\\", "/"),
        "sizeKB": round(os.path.getsize(pdf_path) / 1024, 1),
        "estimatedPages": pages,
        "extractedWords": words if usable else 0,
        "textExtractionStatus": "ok" if usable else "unavailable_font_encoding",
        "headings": headings,
    }
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)

    return payload, text if usable else ""


def parse_oqn_corrections_annexe6(text: str) -> list[dict]:
    """Extrait la table des corrections ex-OQN par GN (Annexe 6 de ATIH-162-5-2025)."""
    idx = text.find("ANNEXE 6")
    if idx < 0:
        return []
    # Cherche l'occurrence réelle du corps (pas la table des matières)
    idx2 = text.find("6. ANNEXE 6", idx + 10)
    chunk = text[idx2:] if idx2 > 0 else text[idx:]
    items: list[dict] = []
    seen: set[str] = set()
    for m in re.finditer(r"\b(\d{4})\s+([^0-9\n]{4,110}?)\s+(\d{1,2}[.,]\d)\s*%", chunk):
        gn, label, pct_str = m.group(1), clean_str(m.group(2)), m.group(3)
        if gn in seen:
            continue
        # Ignore les années/fausses correspondances
        if int(gn[:2]) < 1 or int(gn[:2]) > 27:
            continue
        seen.add(gn)
        items.append({
            "gn": gn,
            "label": label,
            "correctionPct": round(float(pct_str.replace(",", ".")), 2),
        })
    return sorted(items, key=lambda x: x["gn"])


def parse_onc_gn_list(text: str) -> list[dict]:
    """Extrait les 8 GN éligibles au supplément Cancérologie ONC (ATIH-35-2-2026)."""
    idx = text.find("Supplément Cancérologie")
    if idx < 0:
        return []
    chunk = text[idx:]
    items: list[dict] = []
    seen: set[str] = set()
    lines = [clean_str(l) for l in chunk.splitlines() if clean_str(l)]
    for i, line in enumerate(lines):
        m = re.match(r"^(0106|0303|0403|0603|0821|0912|1103|1603)\s+(.+)$", line)
        if not m:
            continue
        gn, label = m.group(1), m.group(2)
        if gn in seen:
            continue
        # Concatène un mot isolé en ligne suivante (ex: "imprécis" pour 1603)
        if label.endswith("de siège") and i + 1 < len(lines) and re.match(r"^[a-zà-ÿ]{3,20}$", lines[i + 1]):
            label = f"{label} {lines[i + 1]}"
        seen.add(gn)
        items.append({"gn": gn, "label": label})
    return items


def norm_transport_label(label: str) -> str:
    s = clean_str(label).lower()
    s = re.sub(r"^suppl[eé]ment\s+st[0-9a-z]+\s+", "", s)
    return s


def norm_coef_category(label: str) -> str:
    s = clean_str(label).lower()
    s = s.replace("l.162-22-6", "l.162-22").replace("l. 162-22-6", "l.162-22")
    s = re.sub(r"du code de la s[eé]curit[eé] sociale\.?", "", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def is_htp_row(row: dict) -> bool:
    return "L" in row.get("gme", "") or "/ HTP" in row.get("label", "")


def round_pct(old: float | None, new: float | None) -> float | None:
    if old is None or new is None or old == 0:
        return None
    return round(((new - old) / abs(old)) * 100.0, 2)


def diff_gmt_sector(prev_rows: list[dict], curr_rows: list[dict]) -> dict:
    p_map = {f"{r['gmt']}|{r['gme']}": r for r in prev_rows}
    c_map = {f"{r['gmt']}|{r['gme']}": r for r in curr_rows}

    added: list[dict] = []
    removed: list[dict] = []
    modified: list[dict] = []
    tzb_pcts: list[float] = []
    tzf1_pcts: list[float] = []
    szh_pcts: list[float] = []
    tarif_changed_count = 0
    label_changed_count = 0

    for k in sorted(c_map.keys() - p_map.keys()):
        r = c_map[k]
        added.append({**r, "mode": "htp" if is_htp_row(r) else "hc"})

    for k in sorted(p_map.keys() - c_map.keys()):
        r = p_map[k]
        removed.append({**r, "mode": "htp" if is_htp_row(r) else "hc"})

    for k in sorted(p_map.keys() & c_map.keys()):
        old, new = p_map[k], c_map[k]
        field_diffs: dict[str, dict] = {}
        has_tarif_diff = False
        for f in TARIF_FIELDS:
            ov, nv = old.get(f), new.get(f)
            if ov != nv:
                has_tarif_diff = True
                field_diffs[f] = {
                    "old": ov,
                    "new": nv,
                    "delta": round(nv - ov, 4) if (ov is not None and nv is not None) else None,
                    "deltaPct": round_pct(ov, nv),
                }
        label_changed = norm_label_cmp(old.get("label", "")) != norm_label_cmp(new.get("label", ""))

        if not has_tarif_diff and not label_changed:
            continue

        if has_tarif_diff:
            tarif_changed_count += 1
        if label_changed:
            label_changed_count += 1

        tzb_pct = field_diffs["tzb"]["deltaPct"] if "tzb" in field_diffs else None
        tzf1_pct = field_diffs["tzf1"]["deltaPct"] if "tzf1" in field_diffs else None
        szh_pct = field_diffs["szh"]["deltaPct"] if "szh" in field_diffs else None

        if tzb_pct is not None:
            tzb_pcts.append(tzb_pct)
        if tzf1_pct is not None:
            tzf1_pcts.append(tzf1_pct)
        if szh_pct is not None:
            szh_pcts.append(szh_pct)

        modified.append({
            "gmt": new["gmt"],
            "gme": new["gme"],
            "cm": new["gme"][:2],
            "gn": new["gme"][:4],
            "mode": "htp" if is_htp_row(new) else "hc",
            "label": new["label"],
            "oldLabel": old["label"] if label_changed else None,
            "labelChanged": label_changed,
            "hasTarifChange": has_tarif_diff,
            "changes": field_diffs,
            "tzbDeltaPct": tzb_pct,
            "tzf1DeltaPct": tzf1_pct,
            "szhDeltaPct": szh_pct,
        })

    def pct_stats(vals: list[float]) -> dict | None:
        if not vals:
            return None
        return {
            "count": len(vals),
            "avg": round(statistics.mean(vals), 2),
            "median": round(statistics.median(vals), 2),
            "min": round(min(vals), 2),
            "max": round(max(vals), 2),
        }

    # Distribution par CM des écarts moyens TZF1 (ou TZB)
    by_cm: dict[str, list[float]] = {}
    for m in modified:
        ref_pct = m["tzf1DeltaPct"] if m["tzf1DeltaPct"] is not None else m["tzbDeltaPct"]
        if ref_pct is not None:
            by_cm.setdefault(m["cm"], []).append(ref_pct)
    cm_summary = [
        {
            "cm": cm,
            "count": len(vals),
            "avgPct": round(statistics.mean(vals), 2),
            "minPct": round(min(vals), 2),
            "maxPct": round(max(vals), 2),
        }
        for cm, vals in sorted(by_cm.items())
    ]

    return {
        "summary": {
            "prevCount": len(prev_rows),
            "currCount": len(curr_rows),
            "added": len(added),
            "removed": len(removed),
            "tarifChanged": tarif_changed_count,
            "labelChanged": label_changed_count,
            "tzbStats": pct_stats(tzb_pcts),
            "tzf1Stats": pct_stats(tzf1_pcts),
            "szhStats": pct_stats(szh_pcts),
        },
        "cmSummary": cm_summary,
        "added": added,
        "removed": removed,
        "modified": modified,
    }


def diff_transport(prev_list: list[dict], curr_list: list[dict]) -> list[dict]:
    p_map = {(x["group"], norm_transport_label(x["label"])): x for x in prev_list}
    c_map = {(x["group"], norm_transport_label(x["label"])): x for x in curr_list}
    out: list[dict] = []
    for k in sorted(set(p_map) | set(c_map)):
        old = p_map.get(k)
        new = c_map.get(k)
        if old and new:
            ov, nv = old["tarif"], new["tarif"]
            out.append({
                "group": new["group"],
                "label": new["label"],
                "status": "modified" if ov != nv else "unchanged",
                "old": ov,
                "new": nv,
                "delta": round(nv - ov, 2),
                "deltaPct": round_pct(ov, nv),
            })
        elif new:
            out.append({
                "group": new["group"],
                "label": new["label"],
                "status": "added",
                "old": None,
                "new": new["tarif"],
                "delta": None,
                "deltaPct": None,
            })
        elif old:
            out.append({
                "group": old["group"],
                "label": old["label"],
                "status": "removed",
                "old": old["tarif"],
                "new": None,
                "delta": None,
                "deltaPct": None,
            })
    return out


def diff_coefs(prev_list: list[dict], curr_list: list[dict], key_fn=clean_str) -> list[dict]:
    p_map = {key_fn(x["label"]): x for x in prev_list}
    c_map = {key_fn(x["label"]): x for x in curr_list}
    out: list[dict] = []
    for k in sorted(set(p_map) | set(c_map)):
        old = p_map.get(k)
        new = c_map.get(k)
        if old and new:
            ov, nv = old["value"], new["value"]
            out.append({
                "label": new["label"],
                "status": "modified" if ov != nv else "unchanged",
                "old": ov,
                "new": nv,
                "delta": round(nv - ov, 6),
            })
        elif new:
            out.append({"label": new["label"], "status": "added", "old": None, "new": new["value"], "delta": None})
        elif old:
            out.append({"label": old["label"], "status": "removed", "old": old["value"], "new": None, "delta": None})
    return out


def diff_pts(prev_list: list[dict], curr_list: list[dict]) -> list[dict]:
    p_map = {clean_str(x["name"]).lower(): x for x in prev_list}
    c_map = {clean_str(x["name"]).lower(): x for x in curr_list}
    out: list[dict] = []
    for k in sorted(set(p_map) | set(c_map)):
        old = p_map.get(k)
        new = c_map.get(k)
        if old and new:
            ov, nv = old["amount"], new["amount"]
            out.append({
                "name": new["name"],
                "status": "modified" if ov != nv else "unchanged",
                "old": ov,
                "new": nv,
                "delta": round(nv - ov, 2),
                "deltaPct": round_pct(ov, nv),
            })
        elif new:
            out.append({"name": new["name"], "status": "added", "old": None, "new": new["amount"], "delta": None, "deltaPct": None})
        elif old:
            out.append({"name": old["name"], "status": "removed", "old": old["amount"], "new": None, "delta": None, "deltaPct": None})
    return out


def main() -> None:
    os.makedirs(GEN_DIR, exist_ok=True)
    os.makedirs(LATEST_DIR, exist_ok=True)

    # 1. Compagnons JSON des 4 classeurs tarifaires SMR
    tarif_specs = [
        (2023, "2023/financement_smr_2023_annexes_tarifaires.xlsx"),
        (2024, "2024/financement_smr_2024_annexes_tarifaires.xlsx"),
        (2025, "2025/financement_smr_2025_annexes_tarifaires.xlsx"),
        (2026, "2026/financement_smr_2026_annexes_tarifaires.xlsx"),
    ]
    parsed_by_year: dict[int, dict] = {}
    for year, rel in tarif_specs:
        xlsx_path = os.path.join(FIN_DIR, rel)
        data = parse_tarif_xlsx(xlsx_path, year)
        parsed_by_year[year] = data
        json_path = os.path.splitext(xlsx_path)[0] + ".json"
        with open(json_path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        print(f"XLSX->JSON {year}: DAF={len(data['daf'])} OQN={len(data['oqn'])} PTS={len(data['pts'])} ({os.path.getsize(json_path)/1024:.0f} KB)")

    # Compagnon latest XLSX -> JSON
    shutil.copy2(
        os.path.join(FIN_DIR, "2026/financement_smr_2026_annexes_tarifaires.json"),
        os.path.join(LATEST_DIR, "financement_smr_annexes_tarifaires.json"),
    )

    # 2. Compagnons TXT + JSON des PDFs de financement & IFAQ
    pdf_specs = [
        {
            "year": "2023",
            "family": "ifaq",
            "rel": "2023/financement_ifaq_2023_notice_technique.pdf",
            "title": "Notice technique IFAQ 2023 — Financement à la qualité",
            "reference": "ATIH (2023)",
        },
        {
            "year": "2024",
            "family": "ifaq",
            "rel": "2024/financement_ifaq_2024_notice_technique.pdf",
            "title": "Notice technique IFAQ 2024 — Financement à la qualité",
            "reference": "ATIH (2024)",
        },
        {
            "year": "2025",
            "family": "smr_notice",
            "rel": "2025/financement_smr_2024_2025_notice_technique_162_5_2025.pdf",
            "title": "Notice technique SMR 2024–2025 — Nouvelles modalités de financement",
            "reference": "N° ATIH-162-5-2025 (23 juin 2025)",
        },
        {
            "year": "2025",
            "family": "ifaq",
            "rel": "2025/financement_ifaq_2025_notice_technique.pdf",
            "title": "Notice technique IFAQ 2025 — Financement à la qualité",
            "reference": "ATIH (2025)",
        },
        {
            "year": "2026",
            "family": "smr_notice",
            "rel": "2026/financement_smr_2026_notice_technique_35_2_2026.pdf",
            "title": "Notice technique SMR 2026 — Nouvelles modalités de financement",
            "reference": "N° ATIH-35-2-2026 (18 février 2026)",
        },
        {
            "year": "2026",
            "family": "ifaq",
            "rel": "2026/financement_ifaq_2026_notice_technique_197_5_2026.pdf",
            "title": "Notice technique IFAQ 2026 — Financement Qualité (dispositif rénové)",
            "reference": "N° ATIH-197-5-2026 (14 septembre 2026)",
        },
    ]

    docs_index: list[dict] = []
    texts_by_ref: dict[str, str] = {}
    for spec in pdf_specs:
        pdf_path = os.path.join(FIN_DIR, spec["rel"])
        meta, txt = write_pdf_companion(pdf_path, {
            "year": spec["year"],
            "family": spec["family"],
            "title": spec["title"],
            "reference": spec["reference"],
        })
        docs_index.append(meta)
        texts_by_ref[spec["rel"]] = txt
        print(f"PDF->TXT/JSON {spec['rel']}: status={meta['textExtractionStatus']} pages={meta['estimatedPages']} words={meta['extractedWords']}")

    # Copier les compagnons latest PDF
    for src_base, dst_base in [
        ("2026/financement_smr_2026_notice_technique_35_2_2026", "financement_smr_notice_technique"),
        ("2026/financement_ifaq_2026_notice_technique_197_5_2026", "financement_ifaq_notice_technique"),
    ]:
        for ext in (".txt", ".json"):
            shutil.copy2(os.path.join(FIN_DIR, src_base + ext), os.path.join(LATEST_DIR, dst_base + ext))

    # Extraire les tables réglementaires vérifiées des notices 2025 & 2026
    oqn_corrections_2025 = parse_oqn_corrections_annexe6(
        texts_by_ref.get("2025/financement_smr_2024_2025_notice_technique_162_5_2025.pdf", "")
    )
    onc_gns_2026 = parse_onc_gn_list(
        texts_by_ref.get("2026/financement_smr_2026_notice_technique_35_2_2026.pdf", "")
    )
    print(f"Notice 162-5-2025 Annexe 6 (corrections ex-OQN par GN): {len(oqn_corrections_2025)} GN")
    print(f"Notice 35-2-2026 ONC (GN éligibles): {len(onc_gns_2026)} GN")

    # 3. Construire les transitions multi-versions (plus récente en premier)
    regulatory_notes = {
        "2025-2026": {
            "badge": "Tarifs reconduits · Nouveautés 2026",
            "sources": ["ATIH-35-2-2026 (18 fév. 2026)", "ATIH-197-5-2026 IFAQ (14 sept. 2026)"],
            "highlights": [
                {
                    "category": "Tarifs GMT & suppléments",
                    "title": "Reconduction intégrale des grilles 2025 (évolution 0 %)",
                    "detail": "Les tarifs nationaux GMT (ex-DAF & ex-OQN), suppléments transport, coefficients géographiques, coefficients de revalorisation salariale (SÉGUR), AE, PTS et MIG téléréadaptation sont reconduits à l'identique (arrêté du 12 janvier 2026).",
                    "sectors": ["daf", "oqn"],
                },
                {
                    "category": "Nouveau supplément",
                    "title": "Création du supplément Cancérologie (ONC) : 17 € / jour",
                    "detail": "Applicable aux séjours passant par les UM 62C (oncologie) ou 56C (oncologie et hématologie) dans l'un des 8 GN d'oncologie listés en Annexe 2. Facturable en sus du GMT pour chaque jour de prise en charge.",
                    "sectors": ["daf", "oqn"],
                },
                {
                    "category": "Calendrier",
                    "title": "Alignement de la campagne tarifaire au 1er janvier 2026",
                    "detail": "La campagne débute désormais le 1er janvier au lieu du 1er mars (double transmission M12/M1 maintenue pour les semaines à cheval).",
                    "sectors": ["daf", "oqn"],
                },
                {
                    "category": "Coefficients",
                    "title": "Pérennisation du coefficient honoraires (LFSS 2026)",
                    "detail": "Initialement prévu jusqu'au 28 février 2026, le coefficient honoraires est pérennisé afin de neutraliser la quote-part d'honoraires libéraux facturés directement à l'Assurance maladie.",
                    "sectors": ["daf", "oqn"],
                },
                {
                    "category": "Dotations",
                    "title": "Populationnelle +2,4 %, pédiatrique +4,7 % et transition 50 %",
                    "detail": "La dotation de transition poursuit sa dé-sécurisation : 75 % en 2025 → 50 % en 2026 → 25 % en 2027 → disparition totale en 2028.",
                    "sectors": ["daf", "oqn"],
                },
                {
                    "category": "Qualité (IFAQ)",
                    "title": "Refonte du dispositif IFAQ 2026 (arrêté du 15 janvier 2026)",
                    "detail": "Clarification, simplification et individualisation par indicateur (rapport IGAS fév. 2024) : financement majoritairement lié à la performance propre de l'établissement (Notice ATIH-197-5-2026).",
                    "sectors": ["daf", "oqn"],
                },
            ],
            "oncEligibleGns": onc_gns_2026,
            "oqnCorrections": [],
        },
        "2024-2025": {
            "badge": "Réforme tarifaire majeure",
            "sources": ["ATIH-162-5-2025 (23 juin 2025)", "Annexes tarifaires SMR 2025"],
            "highlights": [
                {
                    "category": "Tarifs GMT",
                    "title": "Évolution générique +0,48 % (ex-DAF & ex-OQN)",
                    "detail": "Revalorisation générale appliquée à l'ensemble des GMT sur les deux secteurs de financement à compter du 1er mars 2025 (Section 5.4 de la Notice ATIH-162-5-2025).",
                    "sectors": ["daf", "oqn"],
                },
                {
                    "category": "Correction ex-OQN",
                    "title": "Correction d'anomalie tarifaire en HC sur les tarifs ex-OQN",
                    "detail": "En sus des +0,48 %, une correction systématique par GN (+2,7 % à +7,3 % selon le GN) est appliquée aux tarifs GMT d'hospitalisation complète du secteur ex-OQN pour compenser l'effet des séjours < 90 j non clos dans le casemix 2023 (Annexe 6).",
                    "sectors": ["oqn"],
                },
                {
                    "category": "Nouveaux GMT",
                    "title": "Création des GMT d'EVC-EPR (+50 % transférés à l'activité)",
                    "detail": "4 nouveaux GMT par secteur (2 HC ≤ J90 niv. 1 & 2 sans zone forfaitaire, 1 hebdomadaire > J90, 1 HTP) pour permettre la facturation en sus des molécules onéreuses et des transports.",
                    "sectors": ["daf", "oqn"],
                },
                {
                    "category": "Plateaux techniques",
                    "title": "Intégration de l'annexe PTS (Plateaux Techniques Spécialisés)",
                    "detail": "Apparition de l'onglet officiel PTS (Isocinétisme, analyse quantifiée de la marche, balnéothérapie, etc.) dans les annexes de l'arrêté tarifaire 2025.",
                    "sectors": ["daf", "oqn"],
                },
                {
                    "category": "Coefficients",
                    "title": "Suppression de l'onglet coef reprise & mise à jour coef SÉGUR",
                    "detail": "L'annexe IV (coefficient de reprise) est retirée des classeurs tarifaires ; les coefficients de revalorisation salariale (SÉGUR) sont actualisés (EPS : +1,24 % → +1,41 % ; EBNL ex-DAF : -1,80 % → -2,08 % ; EBNL ex-OQN : -1,80 % → -1,11 %).",
                    "sectors": ["daf", "oqn"],
                },
                {
                    "category": "Dotations",
                    "title": "Transition 100 % → 75 % et ajustement pédiatrique",
                    "detail": "La dotation de transition passe à 75 % en 2025. Le seuil d'établissement 100 % pédiatrique passe de 89 % à 80 % et intègre les jeunes adultes (< 26 ans) pris en charge en UM pédiatrique.",
                    "sectors": ["daf", "oqn"],
                },
            ],
            "oncEligibleGns": [],
            "oqnCorrections": oqn_corrections_2025,
        },
        "2023-2024": {
            "badge": "Reconduction tarifaire",
            "sources": ["Arrêté tarifaire 1er juillet 2023 (reconduit 2024)", "ATIH-162-5-2025"],
            "highlights": [
                {
                    "category": "Tarifs GMT",
                    "title": "Reconduction des tarifs du 1er juillet 2023",
                    "detail": "Les grilles tarifaires GMT (ex-DAF & ex-OQN), suppléments transport et coefficients (géo, reprise, SÉGUR) présents dans le fichier 2024 sont strictement identiques à ceux du 1er juillet 2023.",
                    "sectors": ["daf", "oqn"],
                },
                {
                    "category": "Facturation ex-OQN",
                    "title": "Passage en facturation directe CNAM (1er janvier 2024)",
                    "detail": "Démarrage de la facturation directe à la CNAM pour le secteur ex-OQN et compensation ponctuelle via AC pour l'anomalie sur les séjours HC < 90 j non clos (corrigée définitivement dans la grille 2025).",
                    "sectors": ["oqn"],
                },
                {
                    "category": "Dotations",
                    "title": "Dotation de transition maintenue à 100 % & rattrapage +20 M€",
                    "detail": "Maintien de la sécurisation à 100 % sur 2023–2024 ; première étape du rattrapage régional populationnel (+20 M€ en 2024).",
                    "sectors": ["daf", "oqn"],
                },
            ],
            "oncEligibleGns": [],
            "oqnCorrections": [],
        },
    }

    transitions: list[dict] = []
    for y1, y2 in [(2025, 2026), (2024, 2025), (2023, 2024)]:
        p, c = parsed_by_year[y1], parsed_by_year[y2]
        tid = f"{y1}-{y2}"
        daf_diff = diff_gmt_sector(p["daf"], c["daf"])
        oqn_diff = diff_gmt_sector(p["oqn"], c["oqn"])
        trans_daf = diff_transport(p["transportDaf"], c["transportDaf"])
        trans_oqn = diff_transport(p["transportOqn"], c["transportOqn"])
        coef_geo = diff_coefs(p["coefGeo"], c["coefGeo"], key_fn=clean_str)
        coef_reprise = diff_coefs(p["coefReprise"], c["coefReprise"], key_fn=norm_coef_category)
        coef_segur = diff_coefs(p["coefSegur"], c["coefSegur"], key_fn=norm_coef_category)
        pts_diff = diff_pts(p["pts"], c["pts"])

        reg = regulatory_notes[tid]
        transitions.append({
            "id": tid,
            "fromYear": y1,
            "toYear": y2,
            "label": f"{y1} → {y2}",
            "badge": reg["badge"],
            "sources": reg["sources"],
            "highlights": reg["highlights"],
            "oncEligibleGns": reg["oncEligibleGns"],
            "oqnCorrections": reg["oqnCorrections"],
            "sectors": {
                "daf": daf_diff,
                "oqn": oqn_diff,
            },
            "transport": {
                "daf": trans_daf,
                "oqn": trans_oqn,
            },
            "coefs": {
                "geo": coef_geo,
                "reprise": coef_reprise,
                "segur": coef_segur,
            },
            "pts": pts_diff,
        })
        print(
            f"DIFF {tid}: DAF (+{daf_diff['summary']['added']} -{daf_diff['summary']['removed']} ~{daf_diff['summary']['tarifChanged']}) | "
            f"OQN (+{oqn_diff['summary']['added']} -{oqn_diff['summary']['removed']} ~{oqn_diff['summary']['tarifChanged']}) | "
            f"PTS={len(pts_diff)} | SEGUR_mod={sum(1 for x in coef_segur if x['status'] != 'unchanged')}"
        )

    history_payload = {
        "generatedAt": date.today().isoformat(),
        "directory": "data/input/Financement",
        "yearsAvailable": [2023, 2024, 2025, 2026],
        "documents": docs_index,
        "transitions": transitions,
    }
    history_path = os.path.join(GEN_DIR, "financement_history.json")
    with open(history_path, "w", encoding="utf-8") as f:
        json.dump(history_payload, f, ensure_ascii=False, separators=(",", ":"))
    print(f"Written {history_path} ({os.path.getsize(history_path)/1024:.1f} KB)")

    # 4. Manifest latest + README
    manifest = {
        "generatedAt": date.today().isoformat(),
        "directory": "data/input/Financement",
        "activeVersions": {
            "tarifsSmr": "2026",
            "noticeSmr": "2026 (N° ATIH-35-2-2026)",
            "noticeIfaq": "2026 (N° ATIH-197-5-2026)",
        },
        "files": [
            {
                "latestFile": "data/input/Financement/latest/financement_smr_annexes_tarifaires.xlsx",
                "sourceArchive": "data/input/Financement/2026/financement_smr_2026_annexes_tarifaires.xlsx",
                "role": "Annexes tarifaires SMR 2026 (DAF, OQN, Transport, Coef Géo, SÉGUR, PTS)",
                "sizeKB": round(os.path.getsize(os.path.join(LATEST_DIR, "financement_smr_annexes_tarifaires.xlsx")) / 1024, 1),
            },
            {
                "latestFile": "data/input/Financement/latest/financement_smr_annexes_tarifaires.json",
                "sourceArchive": "data/input/Financement/2026/financement_smr_2026_annexes_tarifaires.json",
                "role": "Compagnon JSON ouvert — Annexes tarifaires SMR 2026",
                "sizeKB": round(os.path.getsize(os.path.join(LATEST_DIR, "financement_smr_annexes_tarifaires.json")) / 1024, 1),
            },
            {
                "latestFile": "data/input/Financement/latest/financement_smr_notice_technique.pdf",
                "sourceArchive": "data/input/Financement/2026/financement_smr_2026_notice_technique_35_2_2026.pdf",
                "role": "Notice technique SMR 2026 (N° ATIH-35-2-2026)",
                "sizeKB": round(os.path.getsize(os.path.join(LATEST_DIR, "financement_smr_notice_technique.pdf")) / 1024, 1),
            },
            {
                "latestFile": "data/input/Financement/latest/financement_smr_notice_technique.txt",
                "sourceArchive": "data/input/Financement/2026/financement_smr_2026_notice_technique_35_2_2026.txt",
                "role": "Compagnon texte UTF-8 — Notice technique SMR 2026",
                "sizeKB": round(os.path.getsize(os.path.join(LATEST_DIR, "financement_smr_notice_technique.txt")) / 1024, 1),
            },
            {
                "latestFile": "data/input/Financement/latest/financement_ifaq_notice_technique.pdf",
                "sourceArchive": "data/input/Financement/2026/financement_ifaq_2026_notice_technique_197_5_2026.pdf",
                "role": "Notice technique IFAQ 2026 (N° ATIH-197-5-2026)",
                "sizeKB": round(os.path.getsize(os.path.join(LATEST_DIR, "financement_ifaq_notice_technique.pdf")) / 1024, 1),
            },
            {
                "latestFile": "data/input/Financement/latest/financement_ifaq_notice_technique.txt",
                "sourceArchive": "data/input/Financement/2026/financement_ifaq_2026_notice_technique_197_5_2026.txt",
                "role": "Compagnon texte UTF-8 — Notice technique IFAQ 2026",
                "sizeKB": round(os.path.getsize(os.path.join(LATEST_DIR, "financement_ifaq_notice_technique.txt")) / 1024, 1),
            },
        ],
    }
    with open(os.path.join(LATEST_DIR, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    readme = """# Référentiels Financement SMR & IFAQ organisés

Ce dossier regroupe les documents officiels relatifs aux modalités de financement (arrêtés tarifaires SMR, notices techniques SMR, notices techniques IFAQ) classés par année, accompagnés de versions **ouvertes** (`.json` et `.txt` UTF-8).

## Structure
- `2023/` : Annexes tarifaires SMR (1er juillet 2023) + Notice IFAQ 2023 (+ compagnons `.json`/`.txt`).
- `2024/` : Annexes tarifaires SMR 2024 (reconduction 2023) + Notice IFAQ 2024 (+ compagnons `.json`/`.txt`).
- `2025/` : Annexes tarifaires SMR 2025 + Notice technique SMR 2024–2025 (`ATIH-162-5-2025`, doublon racine dédupliqué) + Notice IFAQ 2025 (+ compagnons `.json`/`.txt`).
- `2026/` : Annexes tarifaires SMR 2026 + Notice technique SMR 2026 (`ATIH-35-2-2026`) + Notice IFAQ 2026 (`ATIH-197-5-2026`) (+ compagnons `.json`/`.txt`).
- `latest/` : Copies des **dernières versions actives** utilisées par `scripts/build_smr_tarifs.py`, indexées dans `manifest.json`.

> **Note sur l'extraction texte PDF** : Les PDFs `notice_ifaq_2023`, `2024` et `2025` emploient des polices intégrées sans table `ToUnicode` exploitable par Ghostscript ; leurs compagnons `.json` indiquent explicitement `textExtractionStatus: "unavailable_font_encoding"` plutôt que de produire un texte erroné.

## Mettre à jour vers une nouvelle année (ex. 2027)
1. Créer `data/input/Financement/2027/` et y placer les fichiers renommés.
2. Ajouter l'année dans `scripts/build_financement_companions.py` et mettre à jour `latest/`.
3. Exécuter `python3 scripts/build_financement_companions.py && python3 scripts/build_smr_tarifs.py`.
"""
    with open(os.path.join(FIN_DIR, "README.md"), "w", encoding="utf-8") as f:
        f.write(readme)


if __name__ == "__main__":
    main()
