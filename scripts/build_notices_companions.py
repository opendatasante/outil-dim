"""Génère les versions compagnon ouvertes (TXT UTF-8 / JSON) des notices techniques
PMSI classées dans data/input/Notices-Techniques/, met à jour latest/ (manifest.json +
README.md), et produit data/generated/notices_history.json avec les diffs
intra-campagne (2025 v0 -> v1 -> v2) et inter-campagnes (2025 -> 2027).

Utilise uniquement la bibliothèque standard Python (parseur PDF 1.7 + ObjStm +
ToUnicode CMap bfchar/bfrange + parseur DOCX XML).
"""

from __future__ import annotations

import difflib
import hashlib
import json
import os
import re
import shutil
import unicodedata
import zipfile
import xml.etree.ElementTree as ET
import zlib
from collections import Counter
from datetime import datetime, timezone
from typing import Any

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NOTICES_DIR = os.path.join(ROOT, "data", "input", "Notices-Techniques")
LATEST_DIR = os.path.join(NOTICES_DIR, "latest")
OUT_JSON = os.path.join(ROOT, "data", "generated", "notices_history.json")


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


# ---------------------------------------------------------------------------
# Parseur PDF 1.7 pur Python (ObjStm + ToUnicode CMap bfchar/bfrange)
# ---------------------------------------------------------------------------

def _parse_pdf_objects(data: bytes) -> dict[int, bytes]:
    objs: dict[int, bytes] = {}
    for m in re.finditer(rb"(?:^|[\r\n])(\d+)\s+(\d+)\s+obj\b(.*?)endobj", data, re.S):
        objs[int(m.group(1))] = m.group(3).strip()

    # Décompresse les objets contenus dans les flux /ObjStm
    for body in list(objs.values()):
        if b"/ObjStm" not in body[:320]:
            continue
        sm = re.search(rb"stream\r?\n(.*?)\r?\nendstream", body, re.S)
        if not sm:
            continue
        hdr = body[: sm.start()]
        nm = re.search(rb"/N\s+(\d+)", hdr)
        fm = re.search(rb"/First\s+(\d+)", hdr)
        if not nm or not fm:
            continue
        n = int(nm.group(1))
        first = int(fm.group(1))
        try:
            dec = zlib.decompress(sm.group(1))
        except Exception:
            continue
        nums_part = dec[:first].decode("latin-1", "replace").split()
        pairs: list[tuple[int, int]] = []
        for i in range(0, min(len(nums_part), n * 2) - 1, 2):
            try:
                pairs.append((int(nums_part[i]), int(nums_part[i + 1])))
            except ValueError:
                break
        for i, (onum, off) in enumerate(pairs):
            start = first + off
            end = first + pairs[i + 1][1] if i + 1 < len(pairs) else len(dec)
            if onum not in objs:
                objs[onum] = dec[start:end].strip()
    return objs


def _get_stream(obj_bytes: bytes | None) -> bytes | None:
    if not obj_bytes:
        return None
    sm = re.search(rb"stream\r?\n(.*?)\r?\nendstream", obj_bytes, re.S)
    if not sm:
        return None
    raw = sm.group(1)
    hdr = obj_bytes[: sm.start()]
    if b"/FlateDecode" in hdr:
        try:
            return zlib.decompress(raw)
        except Exception:
            try:
                # Tolérance flux tronqué / padding
                return zlib.decompressobj().decompress(raw)
            except Exception:
                return None
    return raw


def _parse_cmap(cmap_bytes: bytes) -> dict[bytes, str]:
    mapping: dict[bytes, str] = {}
    text = cmap_bytes.decode("latin-1", "replace")

    for blk in re.findall(r"beginbfchar(.*?)endbfchar", text, re.S):
        for src, dst in re.findall(r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", blk):
            try:
                kb = bytes.fromhex(src)
                vb = bytes.fromhex(dst).decode("utf-16-be", "replace")
                mapping[kb] = vb
            except Exception:
                continue

    for blk in re.findall(r"beginbfrange(.*?)endbfrange", text, re.S):
        # Forme 1 : <start> <end> [<v1> <v2> ...]
        for s_hex, e_hex, arr in re.findall(
            r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*\[(.*?)\]", blk, re.S
        ):
            s = int(s_hex, 16)
            w = len(s_hex) // 2
            vals = re.findall(r"<([0-9A-Fa-f]+)>", arr)
            for idx, v_hex in enumerate(vals):
                try:
                    kb = (s + idx).to_bytes(w, "big")
                    vb = bytes.fromhex(v_hex).decode("utf-16-be", "replace")
                    mapping[kb] = vb
                except Exception:
                    continue
        # Forme 2 : <start> <end> <dest_start>
        cleaned = re.sub(
            r"<[0-9A-Fa-f]+>\s*<[0-9A-Fa-f]+>\s*\[.*?\]", "", blk, flags=re.S
        )
        for s_hex, e_hex, d_hex in re.findall(
            r"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", cleaned
        ):
            s = int(s_hex, 16)
            e = int(e_hex, 16)
            d = int(d_hex, 16)
            w = len(s_hex) // 2
            dw = len(d_hex) // 2
            for code in range(s, min(e, s + 2048) + 1):
                try:
                    kb = code.to_bytes(w, "big")
                    vb = (d + (code - s)).to_bytes(dw, "big").decode("utf-16-be", "replace")
                    mapping[kb] = vb
                except Exception:
                    continue
    return mapping


def _unescape_literal(raw: bytes) -> bytes:
    out = bytearray()
    i = 0
    n = len(raw)
    esc = {
        ord("n"): 10,
        ord("r"): 13,
        ord("t"): 9,
        ord("b"): 8,
        ord("f"): 12,
        40: 40,
        41: 41,
        92: 92,
    }
    while i < n:
        c = raw[i]
        if c == 92 and i + 1 < n:
            i += 1
            nc = raw[i]
            if nc in esc:
                out.append(esc[nc])
            elif 48 <= nc <= 55:
                octs = bytes([nc])
                for _ in range(2):
                    if i + 1 < n and 48 <= raw[i + 1] <= 55:
                        i += 1
                        octs += bytes([raw[i]])
                    else:
                        break
                out.append(int(octs, 8) & 0xFF)
            elif nc in (10, 13):
                if nc == 13 and i + 1 < n and raw[i + 1] == 10:
                    i += 1
            else:
                out.append(nc)
        else:
            out.append(c)
        i += 1
    return bytes(out)


def _decode_pdf_bytes(raw: bytes, is_hex: bool, cmap: dict[bytes, str] | None, klen: int) -> str:
    if is_hex:
        h = re.sub(rb"\s+", b"", raw)
        if len(h) % 2:
            h += b"0"
        try:
            b = bytes.fromhex(h.decode("ascii", "ignore"))
        except ValueError:
            return ""
    else:
        b = _unescape_literal(raw)

    if cmap:
        parts: list[str] = []
        i = 0
        ln = len(b)
        step = klen if klen > 0 else 2
        while i < ln:
            chunk = b[i : i + step]
            if chunk in cmap:
                parts.append(cmap[chunk])
                i += step
            elif step == 2 and i + 1 < ln:
                i += 2
            else:
                val = b[i]
                parts.append(bytes([val]).decode("cp1252", "ignore") if 32 <= val <= 255 else "")
                i += 1
        return "".join(parts)
    return b.decode("cp1252", "replace")


_TOK_RE = re.compile(
    rb"/([A-Za-z0-9_+\-]+)\s+[\d.\-]+\s+Tf"
    rb"|\(((?:\\.|[^\\()])*)\)\s*(Tj|'|\"?)"
    rb"|<([0-9A-Fa-f\s]+)>\s*(Tj|')"
    rb"|\[(.*?)\]\s*TJ"
    rb"|(-?[\d.]+)\s+(-?[\d.]+)\s+(Td|TD)"
    rb"|(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+Tm"
    rb"|\b(T\*)\b",
    re.S,
)


def _extract_page_text(content: bytes, fmap: dict[str, tuple[dict[bytes, str], int]]) -> str:
    parts: list[str] = []
    cur_cmap: dict[bytes, str] | None = None
    cur_klen = 2
    cur_y: float | None = None

    def newline_if_needed() -> None:
        if parts and not parts[-1].endswith("\n"):
            parts.append("\n")

    def space_if_needed() -> None:
        if parts and not parts[-1].endswith((" ", "\n", "\t", "’", "'", "-")):
            parts.append(" ")

    for m in _TOK_RE.finditer(content):
        if m.group(1):
            entry = fmap.get(m.group(1).decode("latin-1", "ignore"))
            if entry:
                cur_cmap, cur_klen = entry
            else:
                cur_cmap, cur_klen = None, 1
        elif m.group(2) is not None:
            op = m.group(3)
            if op in (b"Tj", b"'", b'"'):
                if op in (b"'", b'"'):
                    newline_if_needed()
                parts.append(_decode_pdf_bytes(m.group(2), False, cur_cmap, cur_klen))
        elif m.group(4) is not None:
            if m.group(5) == b"'":
                newline_if_needed()
            parts.append(_decode_pdf_bytes(m.group(4), True, cur_cmap, cur_klen))
        elif m.group(6) is not None:
            arr = m.group(6)
            for am in re.finditer(
                rb"\(((?:\\.|[^\\()])*)\)|<([0-9A-Fa-f\s]+)>|(-?\d+(?:\.\d+)?)",
                arr,
                re.S,
            ):
                if am.group(1) is not None:
                    parts.append(_decode_pdf_bytes(am.group(1), False, cur_cmap, cur_klen))
                elif am.group(2) is not None:
                    parts.append(_decode_pdf_bytes(am.group(2), True, cur_cmap, cur_klen))
                elif am.group(3) is not None:
                    try:
                        kern = float(am.group(3))
                        if kern <= -240:
                            space_if_needed()
                    except ValueError:
                        pass
        elif m.group(7) is not None:
            try:
                dx = float(m.group(7))
                dy = float(m.group(8))
                if abs(dy) > 2.5:
                    newline_if_needed()
                    if cur_y is not None:
                        cur_y += dy
                elif dx > 4.0:
                    space_if_needed()
            except ValueError:
                pass
        elif m.group(10) is not None:
            try:
                new_y = float(m.group(15))
                if cur_y is None or abs(new_y - cur_y) > 2.5:
                    newline_if_needed()
                else:
                    space_if_needed()
                cur_y = new_y
            except ValueError:
                pass
        elif m.group(16) is not None:
            newline_if_needed()

    raw_text = "".join(parts)
    # Nettoie les espaces multiples, artefacts null/contrôle et espaces parasites avant/après tiret
    cleaned_lines: list[str] = []
    for line in raw_text.splitlines():
        line = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\u200b\ufeff]", "", line)
        line = re.sub(r"\s+", " ", line).strip()
        # Retire le bloc d'en-tête PDF encodé sans ToUnicode ("1RWLFH7HFKQLTXHQƒ$7,+-506-6-2024")
        if re.search(r"1RWLFH7HFKQLTXH", line):
            continue
        # Corrige "CIM -10 -FR", "ATIH -506 -6 -2024", "SONOCLOUD -9", "nouveau -nés"
        line = re.sub(r"(?<=[A-Za-zÀ-ÿ0-9])\s+-(?=[A-Za-zÀ-ÿ0-9])", "-", line)
        line = re.sub(r"(?<=[A-Za-zÀ-ÿ0-9])-\s+(?=[0-9A-Z])", "-", line)
        # Corrige "A nnexe" -> "Annexe"
        line = re.sub(r"^A\s+nnexe\b", "Annexe", line)
        if line:
            cleaned_lines.append(line)
    return "\n".join(cleaned_lines)


def _extract_dict_bytes(objs: dict[int, bytes], body: bytes, key: bytes) -> bytes:
    m_ref = re.search(rb"/" + key + rb"\s+(\d+)\s+\d+\s+R", body)
    if m_ref:
        return objs.get(int(m_ref.group(1)), b"")
    m_in = re.search(rb"/" + key + rb"\s*<<", body)
    if not m_in:
        return b""
    start = m_in.end() - 2
    depth = 0
    i = start
    n = len(body)
    while i < n - 1:
        if body[i : i + 2] == b"<<":
            depth += 1
            i += 2
            continue
        if body[i : i + 2] == b">>":
            depth -= 1
            i += 2
            if depth == 0:
                return body[start:i]
            continue
        i += 1
    return body[start:]


def extract_pdf_pages(path: str) -> list[str]:
    with open(path, "rb") as f:
        data = f.read()
    objs = _parse_pdf_objects(data)

    # Localise /Root dans la dernière référence trailer/xref
    root_num = None
    for m in re.finditer(rb"/Root\s+(\d+)\s+\d+\s+R", data):
        root_num = int(m.group(1))
    if root_num is None:
        return []
    cat = objs.get(root_num, b"")
    pm = re.search(rb"/Pages\s+(\d+)\s+\d+\s+R", cat)
    if not pm:
        return []

    pages: list[tuple[bytes, bytes]] = []

    def walk(obj_num: int, inherited_res: bytes = b"") -> None:
        body = objs.get(obj_num, b"")
        res = _extract_dict_bytes(objs, body, b"Resources") or inherited_res
        if re.search(rb"/Type\s*/Pages\b", body):
            km = re.search(rb"/Kids\s*\[(.*?)\]", body, re.S)
            if km:
                for k in re.findall(rb"(\d+)\s+\d+\s+R", km.group(1)):
                    walk(int(k), res)
        elif re.search(rb"/Type\s*/Page\b", body):
            pages.append((body, res))

    walk(int(pm.group(1)))

    # Cache des CMaps par numéro d'objet font
    font_cmap_cache: dict[int, tuple[dict[bytes, str], int]] = {}

    def get_font_cmap(fnum: int) -> tuple[dict[bytes, str], int]:
        if fnum in font_cmap_cache:
            return font_cmap_cache[fnum]
        fb = objs.get(fnum, b"")
        tu = re.search(rb"/ToUnicode\s+(\d+)\s+\d+\s+R", fb)
        if tu:
            st = _get_stream(objs.get(int(tu.group(1))))
            if st:
                cm = _parse_cmap(st)
                if cm:
                    klen = len(next(iter(cm)))
                    font_cmap_cache[fnum] = (cm, klen)
                    return (cm, klen)
        font_cmap_cache[fnum] = ({}, 1)
        return ({}, 1)

    out_pages: list[str] = []
    for pbody, res in pages:
        font_dict = _extract_dict_bytes(objs, res, b"Font")
        fmap: dict[str, tuple[dict[bytes, str], int]] = {}
        for fname, fobj in re.findall(rb"/([A-Za-z0-9_+\-]+)\s+(\d+)\s+\d+\s+R", font_dict):
            fmap[fname.decode("latin-1", "ignore")] = get_font_cmap(int(fobj))

        # Ignore les signatures XObject parasites en lisant uniquement /Contents de la page
        cids: list[int] = []
        cm_arr = re.search(rb"/Contents\s*\[(.*?)\]", pbody, re.S)
        if cm_arr:
            cids = [int(x) for x in re.findall(rb"(\d+)\s+\d+\s+R", cm_arr.group(1))]
        else:
            cm_one = re.search(rb"/Contents\s+(\d+)\s+\d+\s+R", pbody)
            if cm_one:
                cids = [int(cm_one.group(1))]
        chunks = [c for cid in cids if (c := _get_stream(objs.get(cid)))]
        content = b"\n".join(chunks)
        out_pages.append(_extract_page_text(content, fmap))

    return out_pages


def extract_docx_sections(path: str) -> list[str]:
    with zipfile.ZipFile(path) as z:
        xml_data = z.read("word/document.xml")
    root = ET.fromstring(xml_data)
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    paras: list[str] = []
    for p_el in root.findall(".//w:p", ns):
        txt = "".join(t.text or "" for t in p_el.findall(".//w:t", ns))
        txt = re.sub(r"\s+", " ", txt).strip()
        if txt:
            paras.append(txt)
    return ["\n".join(paras)]


# ---------------------------------------------------------------------------
# Structuration en annexes / sections & détection du champ PMSI
# ---------------------------------------------------------------------------

def norm_text(s: str) -> str:
    n = unicodedata.normalize("NFD", s.lower())
    return "".join(c for c in n if unicodedata.category(c) != "Mn")


def detect_champ_from_annexe_title(title: str, doc_type: str = "") -> str:
    if doc_type == "codegeo":
        return "codegeo"
    if doc_type == "complementaire":
        return "transmission"
    t = norm_text(title)
    if "interchamp" in t or "tous champs" in t:
        return "interchamps"
    if "nomenclature" in t or "cim-10" in t or "csar" in t or "ccam" in t:
        return "nomenclatures"
    if "smr" in t or "ssr" in t:
        return "smr"
    if "psychiatrie" in t or re.search(r"\bpsy\b", t):
        return "psy"
    if "had" in t:
        return "had"
    if "mco" in t:
        return "mco"
    if "calendrier" in t or "transmission" in t or "validation" in t:
        return "transmission"
    return "interchamps"


def parse_toc_and_sections(
    pages: list[str], doc_type: str
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Extrait la table des matières (si présente) et découpe les pages en sections."""
    full_lines: list[tuple[int, str]] = []
    for p_idx, p_txt in enumerate(pages, start=1):
        for raw_line in p_txt.splitlines():
            line = re.sub(r"\s+", " ", raw_line).strip()
            if not line:
                continue
            # Corrige "A nnexe 4 :" dû au crénage PDF
            line = re.sub(r"^A\s+nnexe\b", "Annexe", line)
            # Ignore numéros de page isolés et pieds/en-têtes répétitifs ATIH (y compris header non-Unicode 1RWLFH...)
            if re.fullmatch(r"\d{1,3}", line):
                continue
            if re.match(
                r"^(Notice Technique n°\s*ATIH-|1RWLFH7HFKQLTXH|ATIH\s*[-–]|-\d+-\d+-\d{4}|Page \d+/\d+$|Modification du \d+ [a-zûé]+ \d{4}|1[eè]re\s*Modification du|2[eè]me\s*Modification du|Campagne tarifaire et budgétaire \d{4}\s*[–\-]|Champs\s+MCO\s*[–\-]\s*HAD)",
                line,
                re.I,
            ):
                continue
            # Ignore aussi les lignes de tirets de séparation "------------------"
            if re.fullmatch(r"[\-–—_\s]{4,}", line):
                continue
            full_lines.append((p_idx, line))

    if doc_type == "codegeo":
        toc: list[dict[str, Any]] = []
        sections: list[dict[str, Any]] = []
        cur_title = "Introduction — Les codes géographiques PMSI"
        cur_lines: list[str] = []
        for p_idx, line in full_lines:
            if re.match(r"^(Code postal ou code géographique|Quand le code géographique|Fusion de codes postaux|Publication des codes géographiques)", line, re.I):
                if cur_lines:
                    sections.append({
                        "key": f"CG-{len(sections)+1}",
                        "champ": "codegeo",
                        "annexe": "Note Codegéo",
                        "title": cur_title,
                        "page": p_idx,
                        "lines": cur_lines,
                    })
                cur_title = line
                cur_lines = []
            else:
                cur_lines.append(line)
        if cur_lines:
            sections.append({
                "key": f"CG-{len(sections)+1}",
                "champ": "codegeo",
                "annexe": "Note Codegéo",
                "title": cur_title,
                "page": 1,
                "lines": cur_lines,
            })
        for s in sections:
            toc.append({"champ": s["champ"], "annexe": s["annexe"], "title": s["title"], "page": s["page"]})
        return toc, sections

    # Repère le corps principal (après la table des matières, ou dès page 1 pour la notice 31-1)
    toc: list[dict[str, Any]] = []
    toc_end_idx = 0
    in_toc = False
    for idx, (p_idx, line) in enumerate(full_lines):
        if p_idx <= 4 and re.search(r"^(table des mati[eè]res|sommaire)$", line, re.I):
            in_toc = True
            continue
        if in_toc:
            # Une ligne TOC se termine souvent par "... 12" ou contient une suite de points
            m_toc = re.match(r"^(.+?)\s*\.{3,}\s*(\d{1,3})\s*$", line)
            if m_toc:
                title = m_toc.group(1).strip()
                page_num = int(m_toc.group(2))
                if len(title) >= 3:
                    toc.append({
                        "champ": detect_champ_from_annexe_title(title, doc_type),
                        "annexe": title if re.match(r"^annexe\b", title, re.I) else "",
                        "title": title,
                        "page": page_num,
                    })
                toc_end_idx = idx + 1
                continue
            # Sortie de la TOC dès qu'on dépasse la page 5
            if p_idx >= 5 or (idx > toc_end_idx + 12 and toc):
                break
            # Lignes d'en-tête TOC (ex: "Annexe 1 :" suivie de "Nouveautés PMSI ... 5")
            if re.match(r"^(annexe\s*\d|nouveaut[eé]s\b|\d+\.\s|\d+\.\d+\.)", line, re.I):
                toc_end_idx = idx + 1

    # Nettoie la TOC en assignant le champ hérité de chaque "Annexe N"
    cur_toc_champ = "interchamps" if doc_type != "complementaire" else "transmission"
    cur_toc_annexe = ""
    normalized_toc: list[dict[str, Any]] = []
    for item in toc:
        t = item["title"]
        if re.match(r"^annexe\s*\d", t, re.I):
            cur_toc_annexe = t
            cur_toc_champ = detect_champ_from_annexe_title(t, doc_type)
        elif re.match(r"^(nouveaut[eé]s\s+pmsi|consignes\s+communes|nomenclatures)", t, re.I):
            cur_toc_champ = detect_champ_from_annexe_title(t, doc_type)
            if re.match(r"^nouveaut[eé]s\s+pmsi", t, re.I):
                cur_toc_annexe = t
        normalized_toc.append({
            "champ": cur_toc_champ,
            "annexe": cur_toc_annexe,
            "title": t,
            "page": item["page"],
        })

    # Trouve la page exacte où commence la première Annexe (évite d'interpréter la TOC comme des sections)
    body_start_page = 1 if doc_type == "complementaire" else 4
    if doc_type != "complementaire":
        for p_idx, line in full_lines:
            if p_idx >= 3 and re.match(r"^Annexe\s+1\b", line, re.I) and not re.search(r"\.{4,}\s*\d+\s*$", line):
                body_start_page = p_idx
                break

    annexe_re = re.compile(r"^Annexe\s+(\d+)\s*[:\-–.]?\s*(.*)$", re.I)
    sec_re = re.compile(r"^(\d+(?:\.\d+){0,2})\.\s+([A-ZÉÈÊÀÂÎÏÔÙÛÇ«\"(].{3,130})$")

    sections: list[dict[str, Any]] = []
    cur_champ = "transmission" if doc_type == "complementaire" else "interchamps"
    cur_annexe = "Notice" if doc_type == "complementaire" else "Introduction"
    cur_num = "0"
    cur_title = "Présentation générale"
    cur_page = 1
    cur_lines: list[str] = []

    def flush() -> None:
        if cur_lines:
            sections.append({
                "key": f"{cur_champ}:{cur_num}:{norm_text(cur_title)[:48]}",
                "num": cur_num,
                "champ": cur_champ,
                "annexe": cur_annexe,
                "title": cur_title,
                "page": cur_page,
                "lines": cur_lines[:],
            })

    # Ignore les lignes de TOC et n'analyse les sections qu'à partir de body_start_page
    for idx, (p_idx, line) in enumerate(full_lines):
        if p_idx < body_start_page and re.search(r"\.{4,}\s*\d+\s*$", line):
            continue
        if p_idx < body_start_page:
            cur_lines.append(line)
            continue

        # Détection Annexe N (hors TOC)
        ma = annexe_re.match(line)
        if ma and not re.search(r"\.{4,}", line):
            flush()
            ann_num = ma.group(1)
            ann_rest = ma.group(2).strip()
            if not ann_rest and idx + 1 < len(full_lines):
                nxt = full_lines[idx + 1][1]
                if len(nxt) < 120 and not sec_re.match(nxt) and not re.search(r"\.{4,}", nxt):
                    ann_rest = nxt
            cur_annexe = f"Annexe {ann_num}" + (f" — {ann_rest}" if ann_rest else "")
            cur_champ = detect_champ_from_annexe_title(cur_annexe, doc_type)
            cur_num = f"A{ann_num}"
            cur_title = cur_annexe
            cur_page = p_idx
            cur_lines = []
            continue

        # Détection titre de section numérotée (pas une ligne de TOC)
        ms = sec_re.match(line)
        if ms and not re.search(r"\.{4,}", line) and len(line) < 140:
            sec_no = ms.group(1)
            sec_title = ms.group(2).strip()
            if not re.match(r"^(janvier|f[eé]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[eé]cembre|€|\d)", sec_title, re.I):
                flush()
                cur_num = sec_no
                cur_title = f"{sec_no}. {sec_title}"
                cur_page = p_idx
                cur_lines = []
                continue

        cur_lines.append(line)

    flush()
    return normalized_toc, sections


def section_map_by_title(sections: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """Construit un index normalisé par (champ, titre) pour comparer v0/v1/v2."""
    out: dict[str, dict[str, Any]] = {}
    for s in sections:
        if s["title"] == "Présentation générale" and len(s["lines"]) < 3:
            continue
        k = f"{s['champ']}|{s.get('num', '')}|{norm_text(s['title'])[:60]}"
        out[k] = s
    return out


def compute_line_diff(old_lines: list[str], new_lines: list[str], max_items: int = 80) -> list[dict[str, str]]:
    """Produit un diff compact et lisible des lignes ajoutées / supprimées (insensible aux césures/espaces)."""
    def clean_cmp(l: str) -> str:
        return re.sub(r"\s+", " ", l).strip()

    def key_cmp(l: str) -> str:
        return re.sub(r"[\s\-’'«»\".,;:()]+", "", norm_text(l))

    old_c = [clean_cmp(l) for l in old_lines if clean_cmp(l)]
    new_c = [clean_cmp(l) for l in new_lines if clean_cmp(l)]
    old_k = [key_cmp(l) for l in old_c]
    new_k = [key_cmp(l) for l in new_c]

    # Ignore un bloc identique au bruit typographique près (PDF re-exporté)
    if "".join(old_k) == "".join(new_k):
        return []

    sm = difflib.SequenceMatcher(None, old_k, new_k, autojunk=False)
    changes: list[dict[str, str]] = []
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            continue
        if tag in ("replace", "delete"):
            for l in old_c[i1:i2]:
                if len(l) >= 6:
                    changes.append({"kind": "removed", "text": l})
        if tag in ("replace", "insert"):
            for l in new_c[j1:j2]:
                if len(l) >= 6:
                    changes.append({"kind": "added", "text": l})
        if len(changes) >= max_items:
            break
    return changes[:max_items]


def build_intra_year_diff(
    trans_id: str,
    title: str,
    subtitle: str,
    from_doc: dict[str, Any],
    to_doc: dict[str, Any],
    highlights: list[dict[str, Any]],
) -> dict[str, Any]:
    """Compare deux versions d'une même notice (ex: ATIH-506-6-2024 v0 -> v1 -> v2)."""
    def sec_key(s: dict[str, Any]) -> str:
        t = re.sub(r"^\d+(?:\.\d+)*\.\s*", "", norm_text(s["title"]))
        return re.sub(r"[\s\-’'«»\".,;:()]+", "", t)[:55]

    old_secs = [s for s in from_doc["sections"] if s["title"] != "Présentation générale"]
    new_secs = [s for s in to_doc["sections"] if s["title"] != "Présentation générale"]
    old_by_key = {sec_key(s): s for s in old_secs}
    new_by_key = {sec_key(s): s for s in new_secs}

    diffs: list[dict[str, Any]] = []
    seen_k: set[str] = set()

    # Inclut la note liminaire de page 1 (résumé officiel des modifications & signataire)
    old_intro = next((s for s in from_doc["sections"] if s["title"] == "Présentation générale"), None)
    new_intro = next((s for s in to_doc["sections"] if s["title"] == "Présentation générale"), None)
    if old_intro and new_intro:
        # Filtre les lignes de sommaire (suites de points) pour ne comparer que l'éditorial p.1
        def intro_lines(sec: dict[str, Any]) -> list[str]:
            return [l for l in sec["lines"] if not re.search(r"\.{4,}", l) and len(l) >= 6]
        intro_changes = compute_line_diff(intro_lines(old_intro), intro_lines(new_intro), max_items=24)
        if intro_changes:
            diffs.append({
                "champ": "interchamps",
                "status": "modified",
                "title": "Note liminaire & signataire (page 1)",
                "pageOld": 1,
                "pageNew": 1,
                "summary": f"{sum(1 for c in intro_changes if c['kind'] == 'added')} ajout(s), {sum(1 for c in intro_changes if c['kind'] == 'removed')} suppression(s) en page de garde.",
                "excerptOld": None,
                "excerptNew": None,
                "changes": intro_changes,
            })

    for nk, ns in new_by_key.items():
        if not nk or len(nk) < 5:
            continue
        seen_k.add(nk)
        os_match = old_by_key.get(nk)
        if not os_match:
            diffs.append({
                "champ": ns["champ"],
                "status": "added",
                "title": ns["title"],
                "pageOld": None,
                "pageNew": ns["page"],
                "summary": "Nouvelle section introduite dans cette révision.",
                "excerptOld": None,
                "excerptNew": " ".join(ns["lines"][:6])[:480] if ns["lines"] else "",
                "changes": [{"kind": "added", "text": l} for l in ns["lines"][:8] if len(l) >= 6],
            })
        else:
            line_changes = compute_line_diff(os_match["lines"], ns["lines"], max_items=40)
            if line_changes:
                diffs.append({
                    "champ": ns["champ"],
                    "status": "modified",
                    "title": ns["title"],
                    "pageOld": os_match["page"],
                    "pageNew": ns["page"],
                    "summary": f"{sum(1 for c in line_changes if c['kind'] == 'added')} ajout(s), {sum(1 for c in line_changes if c['kind'] == 'removed')} suppression(s) de lignes.",
                    "excerptOld": " ".join(os_match["lines"][:4])[:320] if os_match["lines"] else "",
                    "excerptNew": " ".join(ns["lines"][:4])[:320] if ns["lines"] else "",
                    "changes": line_changes,
                })

    for ok, os_match in old_by_key.items():
        if not ok or len(ok) < 5 or ok in seen_k:
            continue
        diffs.append({
            "champ": os_match["champ"],
            "status": "removed",
            "title": os_match["title"],
            "pageOld": os_match["page"],
            "pageNew": None,
            "summary": "Section retirée ou renommée dans cette révision.",
            "excerptOld": " ".join(os_match["lines"][:6])[:480] if os_match["lines"] else "",
            "excerptNew": None,
            "changes": [{"kind": "removed", "text": l} for l in os_match["lines"][:8] if len(l) >= 6],
        })

    counts_by_champ = Counter(d["champ"] for d in diffs)
    return {
        "id": trans_id,
        "kind": "revision",
        "title": title,
        "subtitle": subtitle,
        "fromDocId": from_doc["id"],
        "toDocId": to_doc["id"],
        "fromLabel": f"{from_doc['reference']} ({from_doc['date']})",
        "toLabel": f"{to_doc['reference']} ({to_doc['date']})",
        "note": None,
        "stats": {
            "total": len(diffs),
            "added": sum(1 for d in diffs if d["status"] == "added"),
            "modified": sum(1 for d in diffs if d["status"] == "modified"),
            "removed": sum(1 for d in diffs if d["status"] == "removed"),
            "pagesOld": from_doc["pages"],
            "pagesNew": to_doc["pages"],
            "wordsOld": from_doc["wordCount"],
            "wordsNew": to_doc["wordCount"],
            "byChamp": dict(counts_by_champ),
        },
        "highlights": highlights,
        "diffs": diffs,
    }


def build_inter_year_diff(
    from_doc: dict[str, Any],
    to_doc: dict[str, Any],
    highlights: list[dict[str, Any]],
) -> dict[str, Any]:
    """Compare deux campagnes distinctes (2025 v2 -> 2027) par champ et section."""
    # Pour une comparaison inter-campagnes, les titres majeurs évoluent :
    # on liste les sections 2027 (ajoutées / poursuivies) et celles de 2025 non reconduites par mot-clé/similitude.
    def topic_tokens(s: str) -> set[str]:
        stop = {
            "des", "les", "une", "pour", "dans", "sur", "avec", "aux", "par",
            "est", "sont", "mise", "jour", "nouveautes", "pmsi", "champ",
            "activite", "modifications", "recueil", "codage", "arrete", "manuel",
            "guide", "methodologique", "annexe", "relative", "relatifs", "relative",
        }
        toks = re.findall(r"[a-z0-9]{4,}", norm_text(s))
        return {t for t in toks if t not in stop}

    # Uniquement les sections de fond (exclut les en-têtes vides)
    old_secs = [s for s in from_doc["sections"] if len(s["title"]) >= 8 and s["title"] != "Présentation générale"]
    new_secs = [s for s in to_doc["sections"] if len(s["title"]) >= 8 and s["title"] != "Présentation générale"]

    matched_old: set[int] = set()
    diffs: list[dict[str, Any]] = []

    for ns in new_secs:
        ntoks = topic_tokens(ns["title"])
        best_idx = -1
        best_score = 0.0
        for oi, os_sec in enumerate(old_secs):
            if os_sec["champ"] != ns["champ"]:
                continue
            otoks = topic_tokens(os_sec["title"])
            seq = difflib.SequenceMatcher(None, norm_text(os_sec["title"]), norm_text(ns["title"])).ratio()
            jac = (len(ntoks & otoks) / len(ntoks | otoks)) if (ntoks and otoks) else 0.0
            score = max(jac, seq * 0.9)
            if score > best_score:
                best_score = score
                best_idx = oi

        if best_idx >= 0 and best_score >= 0.5:
            matched_old.add(best_idx)
            os_sec = old_secs[best_idx]
            line_changes = compute_line_diff(os_sec["lines"], ns["lines"], max_items=30)
            diffs.append({
                "champ": ns["champ"],
                "status": "modified",
                "title": ns["title"],
                "titleOld": os_sec["title"],
                "pageOld": os_sec["page"],
                "pageNew": ns["page"],
                "summary": f"Sujet poursuivi / actualisé (correspondance avec 2025 : « {os_sec['title']} »).",
                "excerptOld": " ".join(os_sec["lines"][:4])[:320] if os_sec["lines"] else "",
                "excerptNew": " ".join(ns["lines"][:4])[:320] if ns["lines"] else "",
                "changes": line_changes,
            })
        else:
            diffs.append({
                "champ": ns["champ"],
                "status": "added",
                "title": ns["title"],
                "pageOld": None,
                "pageNew": ns["page"],
                "summary": "Nouvelle rubrique 2027 (sans équivalent direct dans la notice 2025).",
                "excerptOld": None,
                "excerptNew": " ".join(ns["lines"][:5])[:400] if ns["lines"] else "",
                "changes": [{"kind": "added", "text": l} for l in ns["lines"][:6] if len(l) >= 4],
            })

    for oi, os_sec in enumerate(old_secs):
        if oi in matched_old:
            continue
        diffs.append({
            "champ": os_sec["champ"],
            "status": "removed",
            "title": os_sec["title"],
            "pageOld": os_sec["page"],
            "pageNew": None,
            "summary": "Rubrique 2025 non reconduite à l'identique dans la notice 2027.",
            "excerptOld": " ".join(os_sec["lines"][:5])[:400] if os_sec["lines"] else "",
            "excerptNew": None,
            "changes": [{"kind": "removed", "text": l} for l in os_sec["lines"][:6] if len(l) >= 4],
        })

    counts_by_champ = Counter(d["champ"] for d in diffs)
    return {
        "id": "2025-2027",
        "kind": "campaign",
        "title": "2025 → 2027",
        "subtitle": "Évolution inter-campagnes (MCO · HAD · SMR · PSY)",
        "fromDocId": from_doc["id"],
        "toDocId": to_doc["id"],
        "fromLabel": f"{from_doc['reference']} v2 ({from_doc['date']})",
        "toLabel": f"{to_doc['reference']} ({to_doc['date']})",
        "note": "Aucune notice technique PMSI annuelle 2026 n'est présente dans data/input/ : la comparaison relie directement la version consolidée 2025 (2e modification, 21 mars 2025) à la notice 2027 (18 novembre 2026).",
        "stats": {
            "total": len(diffs),
            "added": sum(1 for d in diffs if d["status"] == "added"),
            "modified": sum(1 for d in diffs if d["status"] == "modified"),
            "removed": sum(1 for d in diffs if d["status"] == "removed"),
            "pagesOld": from_doc["pages"],
            "pagesNew": to_doc["pages"],
            "wordsOld": from_doc["wordCount"],
            "wordsNew": to_doc["wordCount"],
            "byChamp": dict(counts_by_champ),
        },
        "highlights": highlights,
        "diffs": diffs,
    }


def main() -> None:
    specs = [
        {
            "id": "pmsi-2025-v0",
            "rel": "2025/notice_technique_pmsi_2025_506_6_2024_initiale.pdf",
            "year": "2025",
            "docType": "annuelle",
            "title": "Notice technique PMSI 2025 — Version initiale",
            "reference": "ATIH-506-6-2024",
            "date": "20 déc. 2024",
            "champs": ["interchamps", "mco", "had", "smr", "psy", "nomenclatures"],
            "format": "pdf",
        },
        {
            "id": "pmsi-2025-v1",
            "rel": "2025/notice_technique_pmsi_2025_506_6_2024_modif_1_fev2025.pdf",
            "year": "2025",
            "docType": "annuelle",
            "title": "Notice technique PMSI 2025 — 1re modification",
            "reference": "ATIH-506-6-2024 (mod. 1)",
            "date": "20 fév. 2025",
            "champs": ["interchamps", "mco", "had", "smr", "psy", "nomenclatures"],
            "format": "pdf",
        },
        {
            "id": "pmsi-2025-v2",
            "rel": "2025/notice_technique_pmsi_2025_506_6_2024_modif_2_mar2025.pdf",
            "year": "2025",
            "docType": "annuelle",
            "title": "Notice technique PMSI 2025 — 2e modification (consolidée)",
            "reference": "ATIH-506-6-2024 (mod. 2)",
            "date": "21 mars 2025",
            "champs": ["interchamps", "mco", "had", "smr", "psy", "nomenclatures"],
            "format": "pdf",
        },
        {
            "id": "pmsi-2025-comp",
            "rel": "2025/notice_technique_complementaire_pmsi_2025_31_1_2025.pdf",
            "year": "2025",
            "docType": "complementaire",
            "title": "Notice complémentaire — Recueil, transmission et validation PMSI 2025",
            "reference": "ATIH-31-1-2025",
            "date": "26 fév. 2025",
            "champs": ["transmission", "mco", "had", "smr", "psy"],
            "format": "pdf",
        },
        {
            "id": "codegeo-2025",
            "rel": "2025/notice_codegeo_pmsi_2025.docx",
            "year": "2025",
            "docType": "codegeo",
            "title": "Note méthodologique — Codes géographiques PMSI",
            "reference": "ATIH Codegéo",
            "date": "12 juin 2025",
            "champs": ["codegeo", "interchamps"],
            "format": "docx",
        },
        {
            "id": "pmsi-2027",
            "rel": "2027/notice_technique_pmsi_2027_274_8_2026.pdf",
            "year": "2027",
            "docType": "annuelle",
            "title": "Notice technique PMSI 2027 — Nouveautés MCO, HAD, SMR, Psychiatrie",
            "reference": "ATIH-274-8-2026",
            "date": "18 nov. 2026",
            "champs": ["interchamps", "mco", "had", "smr", "psy", "nomenclatures"],
            "format": "pdf",
        },
    ]

    docs_full: dict[str, dict[str, Any]] = {}
    catalog: list[dict[str, Any]] = []

    print("=== Extraction des notices techniques PMSI ===")
    for sp in specs:
        src_path = os.path.join(NOTICES_DIR, sp["rel"])
        if not os.path.exists(src_path):
            raise FileNotFoundError(f"Fichier introuvable: {src_path}")

        if sp["format"] == "pdf":
            pages = extract_pdf_pages(src_path)
        else:
            pages = extract_docx_sections(src_path)

        full_text = "\n\n".join(
            f"=== Page {i} ===\n{p}" if sp["format"] == "pdf" else p
            for i, p in enumerate(pages, start=1)
        )
        word_count = len(full_text.split())
        toc, sections = parse_toc_and_sections(pages, sp["docType"])
        digest = sha256_file(src_path)
        size_kb = round(os.path.getsize(src_path) / 1024, 1)

        base = os.path.splitext(src_path)[0]
        txt_path = base + ".txt"
        json_path = base + ".json"

        with open(txt_path, "w", encoding="utf-8") as f:
            f.write(full_text + "\n")

        doc_payload = {
            "id": sp["id"],
            "title": sp["title"],
            "reference": sp["reference"],
            "date": sp["date"],
            "campaignYear": sp["year"],
            "docType": sp["docType"],
            "format": sp["format"],
            "sourcePath": f"data/input/Notices-Techniques/{sp['rel']}",
            "companionTxt": f"data/input/Notices-Techniques/{os.path.splitext(sp['rel'])[0]}.txt",
            "companionJson": f"data/input/Notices-Techniques/{os.path.splitext(sp['rel'])[0]}.json",
            "sizeKb": size_kb,
            "sha256": digest,
            "pages": len(pages),
            "wordCount": word_count,
            "textExtractionStatus": "ok" if word_count >= 100 else "partial",
            "champs": sp["champs"],
            "toc": toc,
            "sections": [
                {
                    "key": s["key"],
                    "num": s.get("num", ""),
                    "champ": s["champ"],
                    "annexe": s["annexe"],
                    "title": s["title"],
                    "page": s["page"],
                    "lines": s["lines"],
                }
                for s in sections
            ],
            "pagesText": [
                {"page": i, "text": p} for i, p in enumerate(pages, start=1)
            ],
        }

        with open(json_path, "w", encoding="utf-8") as f:
            json.dump(doc_payload, f, ensure_ascii=False, indent=2)

        docs_full[sp["id"]] = doc_payload
        catalog.append({
            k: doc_payload[k]
            for k in (
                "id",
                "title",
                "reference",
                "date",
                "campaignYear",
                "docType",
                "format",
                "sourcePath",
                "companionTxt",
                "companionJson",
                "sizeKb",
                "sha256",
                "pages",
                "wordCount",
                "textExtractionStatus",
                "champs",
            )
        } | {"sectionCount": len(sections), "tocCount": len(toc)})

        print(
            f"  [OK] {sp['id']:15s} | {len(pages):2d} p. | {word_count:5d} mots | "
            f"{len(sections):2d} sections | {size_kb:6.1f} KB"
        )

    # Copie des dernières versions actives dans latest/
    os.makedirs(LATEST_DIR, exist_ok=True)
    latest_copies = [
        ("2027/notice_technique_pmsi_2027_274_8_2026", "notice_technique_pmsi", ".pdf"),
        ("2025/notice_technique_complementaire_pmsi_2025_31_1_2025", "notice_technique_complementaire_pmsi", ".pdf"),
        ("2025/notice_codegeo_pmsi_2025", "notice_codegeo_pmsi", ".docx"),
    ]
    manifest_entries = []
    for src_stem_rel, dst_stem, ext in latest_copies:
        for suf in (ext, ".txt", ".json"):
            src = os.path.join(NOTICES_DIR, src_stem_rel + suf)
            dst = os.path.join(LATEST_DIR, dst_stem + suf)
            shutil.copy2(src, dst)
        manifest_entries.append({
            "role": dst_stem,
            "latestFile": f"data/input/Notices-Techniques/latest/{dst_stem}{ext}",
            "companionTxt": f"data/input/Notices-Techniques/latest/{dst_stem}.txt",
            "companionJson": f"data/input/Notices-Techniques/latest/{dst_stem}.json",
            "sourceArchive": f"data/input/Notices-Techniques/{src_stem_rel}{ext}",
        })

    manifest = {
        "updatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "directory": "data/input/Notices-Techniques",
        "files": manifest_entries,
        "archiveCount": len(catalog),
    }
    with open(os.path.join(LATEST_DIR, "manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    # README dans data/input/Notices-Techniques/
    readme = """# Notices techniques PMSI organisées

Ce dossier regroupe les notices techniques PMSI (MCO, HAD, SMR, Psychiatrie), la notice complémentaire de recueil/transmission/validation et la note sur les codes géographiques PMSI, classées par année et accompagnées de versions **ouvertes** (`.txt` UTF-8 et `.json` structuré).

## Structure

- `2025/`
  - `notice_technique_pmsi_2025_506_6_2024_initiale.pdf` (N° ATIH-506-6-2024, 20 déc. 2024)
  - `notice_technique_pmsi_2025_506_6_2024_modif_1_fev2025.pdf` (1re modification, 20 fév. 2025)
  - `notice_technique_pmsi_2025_506_6_2024_modif_2_mar2025.pdf` (2e modification, 21 mars 2025)
  - `notice_technique_complementaire_pmsi_2025_31_1_2025.pdf` (N° ATIH-31-1-2025, 26 fév. 2025)
  - `notice_codegeo_pmsi_2025.docx` (Note ATIH — Codes géographiques PMSI, 12 juin 2025)
- `2027/`
  - `notice_technique_pmsi_2027_274_8_2026.pdf` (N° ATIH-274-8-2026, 18 nov. 2026)
- `latest/` : copies des dernières versions actives (notice PMSI 2027, notice complémentaire 2025, note codegéo 2025) + `manifest.json`.

> **Note** : aucune notice technique PMSI annuelle 2026 n'était présente dans `data/input/`.

## Ajouter une nouvelle campagne (ex. 2028)

1. Créer `data/input/Notices-Techniques/2028/` et y placer le PDF renommé.
2. Ajouter l'entrée dans `scripts/build_notices_companions.py` et relancer :
   `python3 scripts/build_notices_companions.py`
"""
    with open(os.path.join(NOTICES_DIR, "README.md"), "w", encoding="utf-8") as f:
        f.write(readme)

    # Points clés factuels extraits des textes (en tête de chaque transition, hors sommaire)
    def find_snippet(doc_id: str, pattern: str, max_len: int = 240, min_page: int = 5) -> str:
        text = " ".join(p["text"] for p in docs_full[doc_id]["pagesText"] if p["page"] >= min_page)
        m = re.search(pattern, text, re.I)
        if not m:
            return ""
        start = max(0, m.start() - 35)
        end = min(len(text), m.end() + max_len)
        return re.sub(r"\s+", " ", text[start:end]).strip()

    h_2025_v0_v1 = [
        {
            "category": "Fichcomp MCO / Tests",
            "champs": ["mco"],
            "title": "Précisions Fichcomp — tests HRD pour le cancer de l'ovaire",
            "detail": find_snippet("pmsi-2025-v1", r"HRD") or "Apports de précisions sur le fichier Fichcomp relatif aux tests HRD pour thérapie cible dans le cancer de l'ovaire.",
        },
        {
            "category": "Forfait innovation",
            "champs": ["mco"],
            "title": "Dispositifs médicaux SONOCLOUD et ENDO (points 3.2 et 3.4)",
            "detail": find_snippet("pmsi-2025-v1", r"SONOCLOUD") or "Précisions ajoutées dans le cadre du forfait innovation pour les dispositifs médicaux SONOCLOUD et ENDO.",
        },
    ]

    h_2025_v1_v2 = [
        {
            "category": "Suppression de recueil",
            "champs": ["mco", "interchamps"],
            "title": "Suppression du suivi des ouvertures de lits de soins critiques (points 3.1 et 5.7)",
            "detail": "Le nouveau fichier créé en complément du FICUM pour recueillir les fluctuations du nombre de lits dans les services de réanimation est supprimé suite à la réorientation de la réforme des soins critiques (DGOS).",
        },
    ]

    h_2025_2027 = [
        {
            "category": "Campagne 2027",
            "champs": ["interchamps", "mco", "had", "smr", "psy"],
            "title": "Application au 1er janvier 2027 (Notice ATIH-274-8-2026)",
            "detail": "Nouveautés issues des webinaires des 24 septembre (HAD/MCO) et 6 octobre 2026 (SMR/Psychiatrie), incluant une annexe interchamps et une annexe nomenclatures.",
        },
        {
            "category": "MCO",
            "champs": ["mco"],
            "title": "Entrée en droit commun d'actes RIHN & prévention VRS",
            "detail": "Mise à jour de l'arrêté PMSI MCO, entrée en droit commun d'actes du RIHN et recueil du traitement de prévention des bronchiolites à VRS.",
        },
        {
            "category": "Nomenclatures",
            "champs": ["nomenclatures", "smr", "mco", "had", "psy"],
            "title": "Actualisations CIM-10, CSAR & CCAM descriptive",
            "detail": "Les évolutions de nomenclatures applicables au 1er janvier 2027 sont regroupées dans l'annexe dédiée de la notice ATIH-274-8-2026.",
        },
    ]

    transitions = [
        build_inter_year_diff(docs_full["pmsi-2025-v2"], docs_full["pmsi-2027"], h_2025_2027),
        build_intra_year_diff(
            "2025-v1-v2",
            "2025 v1 → v2",
            "2e modification (21 mars 2025)",
            docs_full["pmsi-2025-v1"],
            docs_full["pmsi-2025-v2"],
            h_2025_v1_v2,
        ),
        build_intra_year_diff(
            "2025-v0-v1",
            "2025 v0 → v1",
            "1re modification (20 fév. 2025)",
            docs_full["pmsi-2025-v0"],
            docs_full["pmsi-2025-v1"],
            h_2025_v0_v1,
        ),
    ]

    # TOC compact par document
    toc_by_doc = {
        doc_id: [
            {
                "champ": s["champ"],
                "annexe": s["annexe"],
                "title": s["title"],
                "page": s["page"],
                "lineCount": len(s["lines"]),
            }
            for s in d["sections"]
            if s["title"] != "Présentation générale"
        ]
        for doc_id, d in docs_full.items()
    }

    output = {
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "directory": "data/input/Notices-Techniques",
        "documents": catalog,
        "latest": manifest_entries,
        "tocByDoc": toc_by_doc,
        "transitions": transitions,
        # Index texte par page pour la recherche plein texte rapide côté API
        "searchIndex": [
            {
                "docId": doc_id,
                "reference": d["reference"],
                "year": d["campaignYear"],
                "docType": d["docType"],
                "title": d["title"],
                "pages": d["pagesText"],
            }
            for doc_id, d in docs_full.items()
        ],
    }

    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False)

    out_kb = os.path.getsize(OUT_JSON) / 1024
    print(f"\nGénéré: {OUT_JSON} ({out_kb:.1f} KB)")
    for tr in transitions:
        st = tr["stats"]
        print(
            f"  {tr['id']:12s}: total={st['total']:3d} "
            f"(+{st['added']} ~{st['modified']} -{st['removed']}) | "
            f"pages {st['pagesOld']}->{st['pagesNew']} | mots {st['wordsOld']}->{st['wordsNew']}"
        )


if __name__ == "__main__":
    main()
