#!/usr/bin/env python3
"""
Génère les versions compagnon ouvertes (.txt UTF-8 et .json structuré) des
6 volumes du Manuel des Groupes Médicoéconomiques (MG-GME SMR 2025 & 2026)
rangés dans data/input/MG-GME/, met à jour latest/ (manifest.json + README.md),
et produit data/generated/mg_gme_history.json (sommaires, index CM/GN et diffs
2025 -> 2026 par volume).

Réutilise le parseur PDF 1.7 pur Python de scripts/build_notices_companions.py
(zéro dépendance externe).
"""

from __future__ import annotations

import difflib
import hashlib
import json
import os
import re
import shutil
import sys
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT = SCRIPT_DIR.parent
sys.path.insert(0, str(SCRIPT_DIR))

from build_notices_companions import extract_pdf_pages  # noqa: E402

MG_DIR = ROOT / "data" / "input" / "MG-GME"
LATEST_DIR = MG_DIR / "latest"
OUT_HISTORY = ROOT / "data" / "generated" / "mg_gme_history.json"

CATALOG: list[dict[str, Any]] = [
    {
        "id": "mg-gme-2025-vol1",
        "year": "2025",
        "volume": 1,
        "title": "MG-GME 2025 — Volume 1 : Principes de la classification et annexes principales",
        "shortTitle": "Vol. 1 — Principes & annexes",
        "relPath": "2025/mg_gme_2025_vol1_provisoire.pdf",
        "originalName": "mg_gme_2025_vol1_provisoire.pdf",
        "statusLabel": "Provisoire · Janv. 2025",
        "latestStem": "",
    },
    {
        "id": "mg-gme-2025-vol2",
        "year": "2025",
        "volume": 2,
        "title": "MG-GME 2025 — Volume 2 : Description détaillée par CM et GN",
        "shortTitle": "Vol. 2 — Description CM & GN",
        "relPath": "2025/mg_gme_2025_vol2_provisoire.pdf",
        "originalName": "mg_gme_2025_vol2_provisoire.pdf",
        "statusLabel": "Provisoire · Janv. 2025",
        "latestStem": "",
    },
    {
        "id": "mg-gme-2025-vol3",
        "year": "2025",
        "volume": 3,
        "title": "MG-GME 2025 — Volume 3 : Annexes volumineuses (CIM-10, libellés, actes…)",
        "shortTitle": "Vol. 3 — Annexes volumineuses",
        "relPath": "2025/mg_gme_2025_vol3_provisoire.pdf",
        "originalName": "mg_gme_2025_vol3_provisoire_0.pdf",
        "statusLabel": "Provisoire · Janv. 2025",
        "latestStem": "",
    },
    {
        "id": "mg-gme-2026-vol1",
        "year": "2026",
        "volume": 1,
        "title": "MG-GME 2026 — Volume 1 : Principes de la classification et annexes principales",
        "shortTitle": "Vol. 1 — Principes & annexes",
        "relPath": "2026/mg_gme_2026_vol1_provisoire.pdf",
        "originalName": "mg_gme_2026_vol1_provisoire.pdf",
        "statusLabel": "Provisoire · Janv. 2026",
        "latestStem": "mg_gme_vol1",
    },
    {
        "id": "mg-gme-2026-vol2",
        "year": "2026",
        "volume": 2,
        "title": "MG-GME 2026 — Volume 2 : Description détaillée par CM et GN",
        "shortTitle": "Vol. 2 — Description CM & GN",
        "relPath": "2026/mg_gme_2026_vol2_provisoire.pdf",
        "originalName": "mg_gme_2026_vol2_provisoire.pdf",
        "statusLabel": "Provisoire · Janv. 2026",
        "latestStem": "mg_gme_vol2",
    },
    {
        "id": "mg-gme-2026-vol3",
        "year": "2026",
        "volume": 3,
        "title": "MG-GME 2026 — Volume 3 : Annexes volumineuses (CIM-10, libellés, actes…)",
        "shortTitle": "Vol. 3 — Annexes volumineuses",
        "relPath": "2026/mg_gme_2026_vol3_provisoire.pdf",
        "originalName": "mg_gme_2026_vol3_provisoire.pdf",
        "statusLabel": "Provisoire · Janv. 2026",
        "latestStem": "mg_gme_vol3",
    },
]


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def norm_ws(s: str) -> str:
    return re.sub(r"\s+", " ", s.replace("\xa0", " ")).strip()


def fold_key(s: str) -> str:
    s = norm_ws(s).lower()
    s = unicodedata.normalize("NFKD", s)
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    return s


def clean_running_line(line: str) -> bool:
    """True si la ligne est un artefact d'en-tête/pied de page à ignorer dans les diffs."""
    s = norm_ws(line)
    if not s:
        return True
    if re.fullmatch(r"\d{1,4}", s):
        return True
    if re.fullmatch(r"202\s*[4567]", s):
        return True
    if re.match(r"^Manuel des GME\s*[–\-—]?\s*Vol\s*\d", s, re.I):
        return True
    if re.match(r"^Manuel des(\s+GME)?$", s, re.I):
        return True
    if re.match(r"^GME\s*[–\-—]?\s*Vol\s*\d", s, re.I):
        return True
    if re.match(r"^[–\-—]\s*Vol\s*\d\s+20\s*2\s*[4567]$", s, re.I):
        return True
    if re.fullmatch(r"GN(\s*\d{4})?", s, re.I):
        return True
    return False


def norm_diff_line(line: str) -> str:
    """Normalise une ligne pour comparer 2025 vs 2026 sans faux positifs de crénage PDF."""
    s = norm_ws(line)
    s = re.sub(r"\b202\s*5\b", "202X", s)
    s = re.sub(r"\b202\s*6\b", "202X", s)
    # Supprime les espaces et points de suite pour neutraliser le crénage PDF ("artic les" == "articles")
    s = re.sub(r"[.\u2026]{2,}", "", s)
    s = re.sub(r"\s+", "", s).lower()
    return s


def clean_heading_text(text: str) -> str:
    """Nettoie les artefacts de crénage PDF et en-têtes concaténés dans les titres de sections."""
    s = norm_ws(text)
    # Supprime d'éventuels en-têtes collés avant un titre ("Manuel des GME – Vol 2 202 6 41 CM 02 ...")
    s = re.sub(r"^Manuel\s+des\s+GME\s*[–\-—]?\s*Vol\s*\d\s+20\s*2\s*\d\s+\d{1,4}\s*", "", s, flags=re.I)
    # Normalise l'apostrophe typographique isolée ("D ’INFORMATIONS" -> "D’INFORMATIONS")
    s = re.sub(r"\s*([’'])\s*", r"\1", s)
    # Acronymes et prépositions majuscules fréquemment éclatés (AVANT les règles génériques)
    s = re.sub(r"\bD\s+U\b", "DU", s)
    s = re.sub(r"\bS\s+M\s+R\b", "SMR", s)
    s = re.sub(r"\bC\s+M\b", "CM", s)
    s = re.sub(r"\bG\s+N\b", "GN", s)
    s = re.sub(r"\(\s+", "(", s)
    s = re.sub(r"\s+\)", ")", s)
    # Recolle les lettrines/crénages majuscules typiques du Vol. 1 ("P RINCIPES", "RINCIPE S")
    s = re.sub(r"\b([A-ZÀ-Ÿ])\s+([A-ZÀ-Ÿ]{3,})\b", r"\1\2", s)
    s = re.sub(r"\b([A-ZÀ-Ÿ]{3,})\s+([A-ZÀ-Ÿ])\b", r"\1\2", s)
    # Rétablit l'espace dans "POUR L’..." si absorbé par la règle générique ci-dessus
    s = re.sub(r"\bPOURL([’'])", r"POUR L\1", s)
    s = re.sub(r"\bRECUEILD([’'])", r"RECUEIL D\1", s)
    s = re.sub(r"\bLIBELL\s*EDES\b", "LIBELLE DES", s)
    s = re.sub(r"\bRE\s+ADAPTATION\b", "READAPTATION", s)
    s = re.sub(r"\bRE\s+ALISATION\b", "REALISATION", s)
    # Corrections ciblées de césures de crénage connues dans les titres CM/GN du Vol. 2
    for bad, good in (
        ("affe ctions", "affections"),
        ("Artériopat hies", "Artériopathies"),
        ("art iculaires", "articulaires"),
        ("ext rémité", "extrémité"),
        ("colon ne", "colonne"),
        ("Post-t ranspla n tation", "Post-transplantation"),
        ("t ranspla n tation", "transplantation"),
        ("d’ organe", "d’organe"),
        (" ,", ","),
    ):
        s = s.replace(bad, good)
    return norm_ws(s)


def extract_sections(vol: int, pages: list[str]) -> list[dict[str, Any]]:
    """Extrait les sections principales (chapitres/annexes pour Vol 1 & 3, CM/GN pour Vol 2)."""
    sections: list[dict[str, Any]] = []
    seen: set[str] = set()

    if vol == 1:
        for p_idx, text in enumerate(pages):
            if p_idx < 6:  # couv + présentation + TOC
                continue
            for raw in text.splitlines():
                line = norm_ws(raw)
                if clean_running_line(line) or len(line) > 130:
                    continue
                if re.search(r"\.{4,}", line):
                    continue
                m_ch = re.match(r"^(\d+(?:\.\d+){0,1})\s+([A-ZÀ-Ÿ][^\n]{3,95})$", line)
                m_an = re.match(r"^(ANNEXE\s+\d+\s*[:\-–—]?\s*[A-ZÀ-Ÿ].*)$", line)
                if m_an:
                    title = norm_ws(m_an.group(1))
                    key = fold_key(title)[:45]
                    if key not in seen:
                        seen.add(key)
                        sections.append({"page": p_idx + 1, "kind": "annexe", "code": "", "title": title})
                elif m_ch and len(m_ch.group(1).split(".")) <= 2:
                    num, rest = m_ch.group(1), m_ch.group(2)
                    # Filtrer les lignes qui ressemblent à des chiffres de tableaux
                    if re.match(r"^(?:Tableau|Figure|Exemples?|Page)\b", rest, re.I):
                        continue
                    if not re.search(r"[a-zA-ZÀ-ÿ]{3,}", rest):
                        continue
                    # Ne garder que titres majeurs (en majuscules ou numérotation X / X.Y courte)
                    if "." in num and not rest[0].isupper():
                        continue
                    if re.match(r"^\d{1,2}$", num) and rest.upper() != rest and len(rest.split()) > 10:
                        continue
                    title = clean_heading_text(f"{num} {rest}")
                    key = fold_key(num)
                    if key not in seen and int(num.split(".")[0]) <= 15:
                        seen.add(key)
                        sections.append({"page": p_idx + 1, "kind": "chapter", "code": num, "title": title})

    elif vol == 2:
        for p_idx, text in enumerate(pages):
            if p_idx < 5:  # couv + TOC
                continue
            lines = [norm_ws(x) for x in text.splitlines() if norm_ws(x) and not clean_running_line(x)]
            head = " ".join(lines[:10])
            # Détecte page de début d'une CM (ex: "CM 01 Affections du système nerveux")
            m_cm = re.search(r"\b(CM\s*\d{2})\s+([A-ZÀ-Ÿ][^|\n]{4,90}?)(?:\s+Arbre de groupage|\s+GN\b|$)", head)
            if m_cm:
                cm_code = re.sub(r"\s+", " ", m_cm.group(1)).upper()
                if cm_code not in seen:
                    seen.add(cm_code)
                    cm_title = clean_heading_text(m_cm.group(2))
                    # Si le titre répète "CM XX ..." en début, ne garder que le libellé
                    cm_title = re.sub(rf"^{re.escape(cm_code)}\s+", "", cm_title, flags=re.I)
                    cm_title = re.sub(r"^CM\s*\d{2}\s+", "", cm_title, flags=re.I)
                    sections.append({"page": p_idx + 1, "kind": "cm", "code": cm_code, "title": f"{cm_code} — {cm_title}"})
                    continue
            # Détecte page de fiche GN (ex: "GN 01 03 Etats végétatifs chroniques...")
            m_gn = None
            for ln in lines[:6]:
                mm = re.match(r"^GN\s*(\d{2})\s*(\d{2})\s+(.{4,110})$", ln)
                if mm:
                    m_gn = mm
                    break
            if m_gn:
                gn_code = f"GN {m_gn.group(1)}{m_gn.group(2)}"
                if gn_code not in seen:
                    seen.add(gn_code)
                    gn_title = clean_heading_text(m_gn.group(3))
                    sections.append({
                        "page": p_idx + 1,
                        "kind": "gn",
                        "code": gn_code,
                        "cm": f"CM {m_gn.group(1)}",
                        "title": f"{gn_code} — {gn_title}",
                    })

    elif vol == 3:
        # Lire le sommaire (p.5) + détecter les pages "ANNEXE X"
        for p_idx, text in enumerate(pages):
            if p_idx < 5:
                continue
            compact = norm_ws(text)
            if len(compact) < 220 and re.search(r"\bANNEXE\s+\d+\b", compact, re.I):
                m_a = re.search(r"\b(ANNEXE\s+(\d+))\b\s*(.*)$", compact, re.I)
                if m_a:
                    code = f"Annexe {m_a.group(2)}"
                    if code not in seen:
                        seen.add(code)
                        rest = norm_ws(m_a.group(3))[:95]
                        sections.append({
                            "page": p_idx + 1,
                            "kind": "annexe",
                            "code": code,
                            "title": f"{code} — {rest}" if rest else code,
                        })
        # Compléter depuis la page de sommaire si une annexe a été manquée
        if len(pages) >= 5:
            toc_txt = norm_ws(pages[4])
            for m in re.finditer(r"Annexe\s+(\d+)\s*[-–—]\s*([^.…]{4,75}?)\s*[.…]{2,}\s*(\d{1,3})", toc_txt, re.I):
                code = f"Annexe {m.group(1)}"
                if code not in seen:
                    seen.add(code)
                    sections.append({
                        "page": int(m.group(3)) + 2,
                        "kind": "annexe",
                        "code": code,
                        "title": f"{code} — {norm_ws(m.group(2))}",
                    })
        sections.sort(key=lambda x: x["page"])

    return sections


def write_companions(entry: dict[str, Any], pages: list[str], sections: list[dict[str, Any]], sha: str, size_bytes: int) -> dict[str, Any]:
    src = MG_DIR / entry["relPath"]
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
        "sourceFile": f"data/input/MG-GME/{entry['relPath']}",
        "sha256": sha,
        "sizeBytes": size_bytes,
        "pageCount": len(pages),
        "wordCount": word_count,
        "sections": sections,
        "pages": [{"page": i + 1, "text": pg} for i, pg in enumerate(pages)],
    }
    json_path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")

    # TXT UTF-8 lisible avec repères de pages
    chunks = [
        f"# {entry['title']}",
        f"# Source : data/input/MG-GME/{entry['relPath']} (origine : {entry['originalName']})",
        f"# Pages : {len(pages)} | Mots : {word_count}",
        "",
    ]
    for i, pg in enumerate(pages):
        chunks.append(f"===== PAGE {i + 1} =====")
        chunks.append(pg.strip())
        chunks.append("")
    txt_path.write_text("\n".join(chunks), encoding="utf-8")

    if entry.get("latestStem"):
        stem = entry["latestStem"]
        shutil.copy2(json_path, LATEST_DIR / f"{stem}.json")
        shutil.copy2(txt_path, LATEST_DIR / f"{stem}.txt")

    return payload


def _find_section_for_page(sections: list[dict[str, Any]], page: int) -> dict[str, Any] | None:
    best = None
    for s in sections:
        if s["page"] <= page:
            best = s
        else:
            break
    return best


def compute_volume_diff(vol: int, doc25: dict[str, Any], doc26: dict[str, Any]) -> dict[str, Any]:
    """Compare un volume 2025 -> 2026 en ignorant les en-têtes/pieds et le simple numéro d'année."""
    pages25 = [p["text"] for p in doc25["pages"]]
    pages26 = [p["text"] for p in doc26["pages"]]
    sec25 = doc25["sections"]
    sec26 = doc26["sections"]

    def meaningful_lines(text: str) -> list[str]:
        out = []
        for raw in text.splitlines():
            ln = norm_ws(raw)
            if clean_running_line(ln):
                continue
            out.append(ln)
        return out

    # Pour Vol 2 (fiches GN), comparer d'abord la liste des codes CM/GN ajoutés/retirés
    gn_added: list[dict[str, Any]] = []
    gn_removed: list[dict[str, Any]] = []
    if vol == 2:
        g25 = {s["code"]: s for s in sec25 if s["kind"] == "gn"}
        g26 = {s["code"]: s for s in sec26 if s["kind"] == "gn"}
        for code, s in g26.items():
            if code not in g25:
                gn_added.append(s)
        for code, s in g25.items():
            if code not in g26:
                gn_removed.append(s)

    max_pages = max(len(pages25), len(pages26))
    # Pour Vol 1 & Vol 2 (84 p. / 235 p.), diff page à page complet
    # Pour Vol 3 (648 p. de tables CIM/actes), résumé + jusqu'à 40 pages modifiées échantillonnées
    changed_items: list[dict[str, Any]] = []
    total_changed_pages = 0
    total_added_lines = 0
    total_removed_lines = 0

    limit_details = 60 if vol <= 2 else 35
    for idx in range(max_pages):
        p25 = pages25[idx] if idx < len(pages25) else ""
        p26 = pages26[idx] if idx < len(pages26) else ""
        l25 = meaningful_lines(p25)
        l26 = meaningful_lines(p26)
        n25 = [norm_diff_line(x) for x in l25]
        n26 = [norm_diff_line(x) for x in l26]
        if n25 == n26:
            continue

        # Calcul rapide des ajouts/retraits réels (en ignorant l'année seule)
        sm = difflib.SequenceMatcher(None, n25, n26, autojunk=vol == 3)
        diff_lines: list[dict[str, str]] = []
        add_n = rem_n = 0
        for tag, i1, i2, j1, j2 in sm.get_opcodes():
            if tag == "equal":
                continue
            if tag in ("delete", "replace"):
                for k in range(i1, i2):
                    rem_n += 1
                    if len(diff_lines) < 36:
                        diff_lines.append({"type": "del", "text": l25[k][:220]})
            if tag in ("insert", "replace"):
                for k in range(j1, j2):
                    add_n += 1
                    if len(diff_lines) < 36:
                        diff_lines.append({"type": "add", "text": l26[k][:220]})

        if add_n == 0 and rem_n == 0:
            continue
        # Ignorer les pages où le seul écart est le numéro de page ou une ligne vide / année / espace
        if add_n == 1 and rem_n == 1:
            a_txt = re.sub(r"202[56]|\d+|\s+", "", diff_lines[0]["text"]).lower()
            b_txt = re.sub(r"202[56]|\d+|\s+", "", diff_lines[1]["text"]).lower()
            if a_txt == b_txt:
                continue
        # Ignorer aussi les paires replace purement dues aux espaces / crénage
        if not diff_lines:
            continue
        non_ws_set_del = {re.sub(r"\s+|[.\u2026]+", "", d["text"]).lower() for d in diff_lines if d["type"] == "del"}
        non_ws_set_add = {re.sub(r"\s+|[.\u2026]+", "", d["text"]).lower() for d in diff_lines if d["type"] == "add"}
        if non_ws_set_del == non_ws_set_add and add_n <= 18 and rem_n <= 18:
            continue

        total_changed_pages += 1
        total_added_lines += add_n
        total_removed_lines += rem_n

        if len(changed_items) < limit_details:
            sec = _find_section_for_page(sec26, idx + 1) or _find_section_for_page(sec25, idx + 1)
            changed_items.append({
                "page": idx + 1,
                "sectionCode": sec["code"] if sec else "",
                "sectionTitle": sec["title"] if sec else f"Page {idx + 1}",
                "cm": sec.get("cm", sec["code"] if sec and sec["kind"] == "cm" else "") if sec else "",
                "addedLines": add_n,
                "removedLines": rem_n,
                "status": "added" if not p25.strip() else ("removed" if not p26.strip() else "modified"),
                "lines": diff_lines,
            })

    return {
        "volume": vol,
        "title": doc26["shortTitle"],
        "fromYear": "2025",
        "toYear": "2026",
        "fromDocId": doc25["id"],
        "toDocId": doc26["id"],
        "fromPages": doc25["pageCount"],
        "toPages": doc26["pageCount"],
        "fromWords": doc25["wordCount"],
        "toWords": doc26["wordCount"],
        "changedPagesTotal": total_changed_pages,
        "addedLinesTotal": total_added_lines,
        "removedLinesTotal": total_removed_lines,
        "truncatedDetails": total_changed_pages > len(changed_items),
        "gnAdded": gn_added,
        "gnRemoved": gn_removed,
        "items": changed_items,
    }


def main() -> None:
    docs_full: dict[str, dict[str, Any]] = {}
    catalog_out: list[dict[str, Any]] = []
    manifest_files: list[dict[str, Any]] = []

    print(f"Processing {len(CATALOG)} MG-GME PDFs in {MG_DIR} ...")
    for entry in CATALOG:
        src = MG_DIR / entry["relPath"]
        if not src.exists():
            print(f"  MISSING: {src}")
            continue
        sha = sha256_file(src)
        size_bytes = src.stat().st_size
        pages = extract_pdf_pages(str(src))
        sections = extract_sections(entry["volume"], pages)
        payload = write_companions(entry, pages, sections, sha, size_bytes)
        docs_full[entry["id"]] = payload

        catalog_out.append({
            "id": entry["id"],
            "year": entry["year"],
            "volume": entry["volume"],
            "title": entry["title"],
            "shortTitle": entry["shortTitle"],
            "statusLabel": entry["statusLabel"],
            "originalName": entry["originalName"],
            "sourceFile": f"data/input/MG-GME/{entry['relPath']}",
            "jsonFile": str(src.with_suffix(".json").relative_to(ROOT)),
            "txtFile": str(src.with_suffix(".txt").relative_to(ROOT)),
            "latestStem": entry["latestStem"],
            "pageCount": payload["pageCount"],
            "wordCount": payload["wordCount"],
            "sizeBytes": size_bytes,
            "sha256": sha[:12],
            "sectionCount": len(sections),
            "sections": sections,
        })

        if entry["latestStem"]:
            stem = entry["latestStem"]
            manifest_files.append({
                "latestFile": f"{stem}.pdf",
                "companions": [f"{stem}.json", f"{stem}.txt"],
                "fromSource": f"data/input/MG-GME/{entry['relPath']}",
                "year": entry["year"],
                "volume": entry["volume"],
                "sha256": sha,
            })

        print(
            f"  OK {entry['id']:18s}  pages={payload['pageCount']:3d}  "
            f"words={payload['wordCount']:7d}  sections={len(sections):3d}"
        )

    diffs: dict[str, dict[str, Any]] = {}
    for vol in (1, 2, 3):
        d25 = docs_full.get(f"mg-gme-2025-vol{vol}")
        d26 = docs_full.get(f"mg-gme-2026-vol{vol}")
        if d25 and d26:
            vd = compute_volume_diff(vol, d25, d26)
            diffs[f"vol{vol}"] = vd
            print(
                f"  DIFF vol{vol} 2025->2026: "
                f"changedPages={vd['changedPagesTotal']} (+{vd['addedLinesTotal']} -{vd['removedLinesTotal']}) "
                f"gn+{len(vd['gnAdded'])} gn-{len(vd['gnRemoved'])} details={len(vd['items'])}"
            )

    OUT_HISTORY.parent.mkdir(parents=True, exist_ok=True)
    history = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "sourceDir": "data/input/MG-GME",
        "coverageNote": "Les 6 PDF classés couvrent les versions provisoires 2025 et 2026 des 3 volumes du Manuel des GME (SMR). Les fichiers Volume_1.pdf à Volume_3.pdf présents dans data/input/ correspondent au Manuel des GHM (MCO) et n'ont pas été déplacés ici.",
        "documents": catalog_out,
        "diffs": diffs,
    }
    OUT_HISTORY.write_text(json.dumps(history, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {OUT_HISTORY} ({OUT_HISTORY.stat().st_size / 1024:.1f} KB)")

    (LATEST_DIR / "manifest.json").write_text(
        json.dumps(
            {
                "generatedAt": history["generatedAt"],
                "description": "Copies de référence de la dernière version disponible des 3 volumes du Manuel des GME SMR (2026 provisoire).",
                "files": manifest_files,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    readme = [
        "# Manuel des Groupes Médicoéconomiques (MG-GME SMR) — Référentiel versionné",
        "",
        "Ce dossier regroupe les 3 volumes des éditions provisoires **2025** et **2026** du Manuel des GME (SMR), accompagnés de leurs versions compagnon ouvertes (`.txt` UTF-8 paginé et `.json` structuré).",
        "",
        "> **Note de périmètre** : les fichiers `Volume_1.pdf`, `Volume_2.pdf` et `Volume_3.pdf` laissés à la racine de `data/input/` correspondent au **Manuel des GHM (MCO 2026)** et non aux GME SMR.",
        "",
        "## Organisation",
        "",
        "- `2025/` : édition provisoire 2025 (Vol. 1, 2 et 3).",
        "- `2026/` : édition provisoire 2026 (Vol. 1, 2 et 3).",
        "- `latest/` : copies uniques de la dernière version (2026) avec `manifest.json`.",
        "",
        "## Fichiers archivés",
        "",
        "| Année | Vol. | Titre | Pages | Mots | Fichier | Nom d'origine |",
        "|---|---:|---|---:|---:|---|---|",
    ]
    for d in catalog_out:
        readme.append(
            f"| {d['year']} | {d['volume']} | {d['shortTitle']} | {d['pageCount']} | {d['wordCount']} | `{d['sourceFile']}` | `{d['originalName']}` |"
        )
    readme.extend([
        "",
        "## Régénération",
        "",
        "```bash",
        "python3 scripts/build_mg_gme_companions.py",
        "```",
        "",
    ])
    (MG_DIR / "README.md").write_text("\n".join(readme), encoding="utf-8")
    print("Wrote latest/manifest.json and README.md")


if __name__ == "__main__":
    main()
