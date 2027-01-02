"""Fusionne les référentiels CIM-10 et SMR/GME 2026 en JSON optimisés pour Next.js / Vercel.

Sources utilisées (uniquement la bibliothèque standard Python) :
- LIBCIM10MULTI.TXT (CP1252) : libellés court/long + flags MCO/HAD, SMR/SSR, PSY
- ClaML 2019 XML : arborescence (chapitres, blocs, catégories), dague/astérisque,
  frenchspecific, inclusions, exclusions, conseils de codage, définitions, notes
- fichiers_associes_provisoire_050126/CIM_infos_SMR.xlsx (DIAG10) : CM, Profil,
  orientant 2e intention, CMA, listes GN 1..4
- fichiers_associes_provisoire_050126/CMA_exclusion.xlsx (CMA_Exclusions) : listes
  d'exclusions des CMA de niveau 2 (dédoublonnées via "Même liste que ...")
"""

from __future__ import annotations

import glob
import json
import os
import re
import unicodedata
import xml.etree.ElementTree as ET
import zipfile
from collections import Counter, defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INPUT_DIR = os.path.join(ROOT, "data", "input")
CIM_LATEST_DIR = os.path.join(INPUT_DIR, "CIM-10", "latest")
OUT_DIR = os.path.join(ROOT, "data", "generated")
ASSOC_DIR = os.path.join(INPUT_DIR, "fichiers_associes_provisoire_050126")

NS_MAIN = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
NS_REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
COL_RE = re.compile(r"^([A-Z]+)")


def norm_code(code: str) -> str:
    """Normalise un code CIM-10 (majuscules, sans espace ni point)."""
    return code.strip().upper().replace(".", "")


def norm_search(text: str) -> str:
    """Normalise un texte pour recherche insensible aux accents et à la casse."""
    if not text:
        return ""
    nfd = unicodedata.normalize("NFD", text.lower())
    return "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn")


def read_xlsx_sheet(xlsx_path: str, sheet_name: str) -> list[dict[int, str]]:
    """Lit un onglet .xlsx avec la stdlib Python (retourne une liste de lignes {col_idx: valeur})."""
    with zipfile.ZipFile(xlsx_path, "r") as zf:
        # Shared strings
        shared: list[str] = []
        if "xl/sharedStrings.xml" in zf.namelist():
            sst_root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in sst_root.findall(f"{NS_MAIN}si"):
                parts = [t.text or "" for t in si.iter(f"{NS_MAIN}t")]
                shared.append("".join(parts))

        # Locate sheet target via workbook.xml + rels
        wb_root = ET.fromstring(zf.read("xl/workbook.xml"))
        rels_root = ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
        rel_map = {
            rel.attrib["Id"]: rel.attrib["Target"].lstrip("/")
            for rel in rels_root
        }

        target = None
        for sh in wb_root.iter(f"{NS_MAIN}sheet"):
            if sh.attrib.get("name") == sheet_name:
                rid = sh.attrib[f"{NS_REL}id"]
                target = rel_map[rid]
                if not target.startswith("xl/"):
                    target = "xl/" + target
                break

        if target is None:
            raise ValueError(f"Onglet '{sheet_name}' introuvable dans {xlsx_path}")

        rows: list[dict[int, str]] = []
        with zf.open(target) as stream:
            for _, elem in ET.iterparse(stream, events=("end",)):
                if elem.tag != f"{NS_MAIN}row":
                    continue
                row: dict[int, str] = {}
                for c in elem.findall(f"{NS_MAIN}c"):
                    ref = c.attrib.get("r", "")
                    m = COL_RE.match(ref)
                    if not m:
                        continue
                    col_letters = m.group(1)
                    col_idx = 0
                    for ch in col_letters:
                        col_idx = col_idx * 26 + (ord(ch) - 64)
                    col_idx -= 1  # 0-based

                    t = c.attrib.get("t")
                    v = c.find(f"{NS_MAIN}v")
                    val = ""
                    if t == "s" and v is not None and v.text is not None:
                        val = shared[int(v.text)]
                    elif t == "inlineStr":
                        val = "".join(tn.text or "" for tn in c.iter(f"{NS_MAIN}t"))
                    elif v is not None and v.text is not None:
                        val = v.text
                    row[col_idx] = val
                rows.append(row)
                elem.clear()
        return rows


def extract_rubric_text(label_elem: ET.Element) -> dict:
    """Extrait proprement le texte d'un élément <Label> ClaML + ses éventuelles références."""
    refs: list[str] = []
    for ref in label_elem.iter("Reference"):
        if ref.text:
            refs.append(ref.text.strip())
    # Recompose texte proprement en conservant les sauts de liste/paragraphe
    text = "".join(label_elem.itertext())
    text = re.sub(r"[ \t\r\n]+", " ", text).strip()
    out: dict = {"t": text}
    if refs:
        out["r"] = refs
    return out


def parse_claml(xml_path: str) -> tuple[dict, list[dict]]:
    """Parse le ClaML XML et retourne (nodes_by_code, chapters_tree)."""
    tree = ET.parse(xml_path)
    root = tree.getroot()

    nodes: dict[str, dict] = {}
    rubric_keep = {
        "preferred",
        "inclusion",
        "exclusion",
        "coding-hint",
        "definition",
        "note",
        "text",
        "introduction",
        "footnote",
    }

    for cls in root.findall("Class"):
        raw_code = cls.attrib["code"].strip()
        kind = cls.attrib["kind"]
        usage = cls.attrib.get("usage")  # 'dagger' | 'aster' | None
        sup_el = cls.find("SuperClass")
        parent = sup_el.attrib["code"].strip() if sup_el is not None else None
        subs = [sc.attrib["code"].strip() for sc in cls.findall("SubClass")]

        french_specific = False
        for meta in cls.findall("Meta"):
            if meta.attrib.get("name") == "frenchspecific" and meta.attrib.get("value", "").lower() in ("true", "1", "yes"):
                french_specific = True

        preferred = ""
        rubrics: dict[str, list[dict]] = defaultdict(list)
        for rub in cls.findall("Rubric"):
            rkind = rub.attrib.get("kind", "")
            if rkind not in rubric_keep:
                continue
            label_el = rub.find("Label")
            if label_el is None:
                continue
            if rkind == "preferred":
                if not preferred:
                    preferred = extract_rubric_text(label_el)["t"]
            else:
                item = extract_rubric_text(label_el)
                if item["t"]:
                    rubrics[rkind].append(item)

        nodes[raw_code] = {
            "code": raw_code,
            "norm": norm_code(raw_code),
            "kind": kind,
            "parent": parent,
            "subs": subs,
            "preferred": preferred,
            "usage": usage,  # dagger / aster
            "fr": french_specific,
            "rubrics": dict(rubrics),
        }

    # Construit l'arbre compact chapitres -> blocs -> catégories 3 car.
    chapters: list[dict] = []
    for n in nodes.values():
        if n["kind"] != "chapter":
            continue
        blocks = []
        for bcode in n["subs"]:
            b = nodes.get(bcode)
            if not b:
                continue
            cats = []
            for ccode in b["subs"]:
                c = nodes.get(ccode)
                if not c:
                    continue
                cats.append({
                    "code": c["code"],
                    "norm": c["norm"],
                    "label": c["preferred"],
                })
            blocks.append({
                "code": b["code"],
                "label": b["preferred"],
                "categories": cats,
            })
        chapters.append({
            "code": n["code"],
            "label": n["preferred"],
            "blocks": blocks,
        })

    return nodes, chapters


def find_claml_ancestors(norm: str, claml_by_norm: dict[str, dict]) -> dict:
    """Retrouve le nœud ClaML exact ou le parent le plus proche + chapitre + bloc."""
    exact = claml_by_norm.get(norm)
    anchor = exact

    if anchor is None:
        # Essaie les préfixes décroissants (ex: Z992+8 -> Z992 -> Z99)
        for length in range(len(norm) - 1, 2, -1):
            cand = norm[:length]
            if cand in claml_by_norm:
                anchor = claml_by_norm[cand]
                break

    chapter_code = chapter_label = block_code = block_label = None
    parent_claml = None
    if anchor is not None:
        if exact is None:
            parent_claml = anchor["code"]
        cur = anchor
        seen = set()
        while cur is not None and cur["code"] not in seen:
            seen.add(cur["code"])
            if cur["kind"] == "block" and block_code is None:
                block_code = cur["code"]
                block_label = cur["preferred"]
            elif cur["kind"] == "chapter" and chapter_code is None:
                chapter_code = cur["code"]
                chapter_label = cur["preferred"]
            pcode = cur["parent"]
            cur = claml_by_code.get(pcode) if pcode else None

    return {
        "exact": exact,
        "anchor": anchor,
        "inherited_from": parent_claml,
        "chapter_code": chapter_code,
        "chapter_label": chapter_label,
        "block_code": block_code,
        "block_label": block_label,
    }


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(os.path.join(OUT_DIR, "details"), exist_ok=True)

    # 1. LIBCIM10MULTI (référence latest)
    lib_path = os.path.join(CIM_LATEST_DIR, "cim10_libcim10multi_latest.txt")
    if not os.path.exists(lib_path):
        lib_path = os.path.join(INPUT_DIR, "LIBCIM10MULTI.TXT")
    codes: dict[str, dict] = {}
    with open(lib_path, "r", encoding="cp1252") as f:
        for line in f:
            line = line.rstrip("\r\n")
            if not line:
                continue
            parts = line.split("|")
            if len(parts) != 6:
                continue
            raw_code, mco_type, ssr_prof, psy_type, short_lib, long_lib = parts
            ncode = norm_code(raw_code)
            codes[ncode] = {
                "code": ncode,
                "mco": mco_type.strip(),
                "ssr": ssr_prof.strip(),
                "psy": psy_type.strip(),
                "short": short_lib.strip(),
                "long": long_lib.strip(),
            }
    print(f"[1/4] {os.path.relpath(lib_path, ROOT)} : {len(codes)} codes chargés")

    # 2. ClaML XML (référence latest)
    latest_xml = os.path.join(CIM_LATEST_DIR, "cim10_claml_latest.xml")
    if os.path.exists(latest_xml):
        xml_path = latest_xml
    else:
        xml_files = glob.glob(os.path.join(INPUT_DIR, "*.xml"))
        if not xml_files:
            raise FileNotFoundError("Fichier XML ClaML introuvable")
        xml_path = xml_files[0]
    global claml_by_code
    claml_by_code, chapters = parse_claml(xml_path)
    claml_by_norm = {
        n["norm"]: n for n in claml_by_code.values() if n["kind"] == "category"
    }
    print(f"[2/4] {os.path.relpath(xml_path, ROOT)} : {len(claml_by_code)} classes ({len(chapters)} chapitres)")

    # 3. CIM_infos_SMR.xlsx (DIAG10)
    cim_smr_path = os.path.join(ASSOC_DIR, "CIM_infos_SMR.xlsx")
    smr_rows = read_xlsx_sheet(cim_smr_path, "DIAG10")
    smr_matched = 0
    smr_only = 0
    cm_counts: Counter = Counter()
    cma_count = 0
    sec_intent_count = 0

    for row in smr_rows[1:]:
        raw_code = row.get(0, "").strip()
        if not raw_code:
            continue
        ncode = norm_code(raw_code)
        cm = row.get(2, "").strip()
        prof = row.get(3, "").strip()
        prof2 = row.get(4, "").strip()
        sec = row.get(5, "").strip()
        cma = row.get(6, "").strip()
        listes = [
            row.get(i, "").strip()
            for i in (7, 8, 9, 10)
            if row.get(i, "").strip()
        ]
        if ncode not in codes:
            smr_only += 1
            codes[ncode] = {
                "code": ncode,
                "mco": "",
                "ssr": prof,
                "psy": "",
                "short": row.get(1, "").strip(),
                "long": row.get(1, "").strip(),
            }
        else:
            smr_matched += 1
        rec = codes[ncode]
        rec["cm"] = cm
        rec["prof_smr"] = prof
        rec["prof2_smr"] = prof2
        rec["sec_intent"] = bool(sec)
        rec["cma"] = bool(cma)
        rec["listes_gn"] = listes
        if cm:
            cm_counts[cm] += 1
        if rec["cma"]:
            cma_count += 1
        if rec["sec_intent"]:
            sec_intent_count += 1
    print(f"[3/4] CIM_infos_SMR.xlsx : {smr_matched} joints, {smr_only} nouveaux, {cma_count} CMA, {sec_intent_count} 2e intention")

    # 4. CMA_exclusion.xlsx (CMA_Exclusions)
    cma_ex_path = os.path.join(ASSOC_DIR, "CMA_exclusion.xlsx")
    ex_rows = read_xlsx_sheet(cma_ex_path, "CMA_Exclusions")
    cma_lists: dict[str, list[str]] = {}  # canonical_code -> list of excluded norm codes
    cma_alias: dict[str, str] = {}  # norm_code -> canonical_code
    same_re = re.compile(r"M[êe]me liste que\s+(\S+)", re.IGNORECASE)

    for row in ex_rows[1:]:
        raw_cma = row.get(0, "").strip()
        liste_txt = row.get(1, "").strip()
        if not raw_cma or not liste_txt:
            continue
        ncma = norm_code(raw_cma)
        m = same_re.match(liste_txt)
        if m:
            target = norm_code(m.group(1))
            cma_alias[ncma] = target
        else:
            excl_codes = sorted({norm_code(tok) for tok in liste_txt.split() if tok.strip()})
            cma_lists[ncma] = excl_codes
            cma_alias[ncma] = ncma

    print(f"[4/4] CMA_exclusion.xlsx : {len(cma_alias)} codes CMA indexés ({len(cma_lists)} listes uniques)")

    # Assemblage de l'index de recherche léger + shards de détails par première lettre
    search_index: list[list] = []
    details_by_letter: dict[str, dict[str, dict]] = defaultdict(dict)
    exact_claml_hits = 0
    inherited_claml_hits = 0

    for ncode in sorted(codes.keys()):
        rec = codes[ncode]
        anc = find_claml_ancestors(ncode, claml_by_norm)
        exact = anc["exact"]
        anchor = anc["anchor"]
        if exact is not None:
            exact_claml_hits += 1
        elif anchor is not None:
            inherited_claml_hits += 1

        display_code = exact["code"] if exact else (
            ncode[:3] + "." + ncode[3:] if len(ncode) > 3 else ncode
        )
        usage = exact["usage"] if exact else (anchor["usage"] if anchor else None)
        fr = exact["fr"] if exact else False

        # Compact search row:
        # [code, displayCode, longLabel, shortLabel, mco, ssr, psy, cm, cma(0/1), secIntent(0/1), chapterCode, usage("dagger"|"aster"|""), hasNotes(0/1)]
        rubrics = anchor["rubrics"] if anchor else {}
        has_notes = 1 if any(k in rubrics for k in ("inclusion", "exclusion", "coding-hint", "note", "definition")) else 0
        search_index.append([
            ncode,
            display_code,
            rec["long"],
            rec["short"],
            rec.get("mco", ""),
            rec.get("ssr", ""),
            rec.get("psy", ""),
            rec.get("cm", ""),
            1 if rec.get("cma") else 0,
            1 if rec.get("sec_intent") else 0,
            anc["chapter_code"] or "",
            usage or "",
            has_notes,
        ])

        # Shard détaillé
        letter = ncode[0] if ncode else "_"
        detail: dict = {
            "code": ncode,
            "displayCode": display_code,
            "short": rec["short"],
            "long": rec["long"],
            "mco": rec.get("mco", ""),
            "ssr": rec.get("ssr", ""),
            "psy": rec.get("psy", ""),
        }
        if rec.get("cm"):
            detail["cm"] = rec["cm"]
        if rec.get("prof_smr"):
            detail["profSmr"] = rec["prof_smr"]
        if rec.get("prof2_smr"):
            detail["prof2Smr"] = rec["prof2_smr"]
        if rec.get("sec_intent"):
            detail["secIntent"] = True
        if rec.get("cma"):
            detail["cma"] = True
            if ncode in cma_alias:
                detail["cmaExclKey"] = cma_alias[ncode]
        if rec.get("listes_gn"):
            detail["listesGn"] = rec["listes_gn"]
        if anc["chapter_code"]:
            detail["chapter"] = {"code": anc["chapter_code"], "label": anc["chapter_label"]}
        if anc["block_code"]:
            detail["block"] = {"code": anc["block_code"], "label": anc["block_label"]}
        if anc["inherited_from"]:
            detail["clamlParent"] = anc["inherited_from"]
        if usage:
            detail["usage"] = usage
        if fr:
            detail["fr"] = True
        if rubrics:
            detail["rubrics"] = rubrics
        details_by_letter[letter][ncode] = detail

    # Écriture des fichiers JSON
    with open(os.path.join(OUT_DIR, "index.json"), "w", encoding="utf-8") as f:
        json.dump(search_index, f, ensure_ascii=False, separators=(",", ":"))

    with open(os.path.join(OUT_DIR, "chapters.json"), "w", encoding="utf-8") as f:
        json.dump(chapters, f, ensure_ascii=False, separators=(",", ":"))

    with open(os.path.join(OUT_DIR, "cma_exclusions.json"), "w", encoding="utf-8") as f:
        json.dump({"alias": cma_alias, "lists": cma_lists}, f, ensure_ascii=False, separators=(",", ":"))

    for letter, data in sorted(details_by_letter.items()):
        with open(os.path.join(OUT_DIR, "details", f"{letter}.json"), "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, separators=(",", ":"))

    manifest_path = os.path.join(CIM_LATEST_DIR, "manifest.json")
    versions = {}
    if os.path.exists(manifest_path):
        with open(manifest_path, "r", encoding="utf-8") as mf:
            manifest = json.load(mf)
            versions = {
                "libcimYear": manifest.get("libcim10multi", {}).get("year", "2027"),
                "clamlYear": manifest.get("claml", {}).get("year", "2025"),
                "pmsiPdfYear": manifest.get("pmsiVolume1Pdf", {}).get("year", "2026"),
            }

    stats = {
        "totalCodes": len(codes),
        "chapters": len(chapters),
        "blocks": sum(len(c["blocks"]) for c in chapters),
        "exactClamlHits": exact_claml_hits,
        "inheritedClamlHits": inherited_claml_hits,
        "cmaCount": cma_count,
        "cmaExclusionKeys": len(cma_alias),
        "cmaUniqueLists": len(cma_lists),
        "secIntentCount": sec_intent_count,
        "cmDistribution": dict(sorted(cm_counts.items())),
        **({"versions": versions} if versions else {}),
    }
    with open(os.path.join(OUT_DIR, "stats.json"), "w", encoding="utf-8") as f:
        json.dump(stats, f, ensure_ascii=False, indent=2)

    # Taille des fichiers générés
    total_mb = sum(
        os.path.getsize(os.path.join(dirpath, fn))
        for dirpath, _, fns in os.walk(OUT_DIR)
        for fn in fns
    ) / (1024 * 1024)
    print(f"DONE! Exact ClaML: {exact_claml_hits}, Inherited: {inherited_claml_hits}")
    print(f"Total generated size: {total_mb:.2f} MB in {OUT_DIR}")


if __name__ == "__main__":
    main()
