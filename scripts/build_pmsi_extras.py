"""Extrait les référentiels complémentaires SMR / GME 2026 (stdlib Python uniquement) :
- data/generated/cma_ccam.json      : 21 actes CCAM CMA (liste 9100)
- data/generated/fg_errors.json     : erreurs de la fonction groupage (FG_erreurs.TXT)
- data/generated/csar_ref.json      : transcodage CSAR <-> CSARR, intervenants, modulateurs, pondérations
- data/generated/gme_ref.json       : tests GN, seuils GR, règles GL, actes spéciaux CSAR par liste GN
"""

from __future__ import annotations

import json
import os
import re
import xml.etree.ElementTree as ET
import zipfile
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INPUT_DIR = os.path.join(ROOT, "data", "input")
ASSOC_DIR = os.path.join(INPUT_DIR, "MG-GME", "latest", "fichiers_associes")
CSAR_LATEST_DIR = os.path.join(INPUT_DIR, "CSARR-CSAR", "latest")
OUT_DIR = os.path.join(ROOT, "data", "generated")

NS_MAIN = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
NS_REL = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"
COL_RE = re.compile(r"^([A-Z]+)")

# Nouveautés intervenants CSAR 2027 (Notice technique ATIH-274-8-2026, Annexe 5, p. 26)
CSAR_2027_UPDATES: dict[str, str] = {
    "10S04": "2027 : ajout pédicure-podologue, podo-orthésiste, orthoprothésiste, éducateur spécialisé, éducateur de jeunes enfants, animateur, moniteur d'auto-école, moniteur éducateur, éducateur sportif, ergonome, moniteur d'atelier, socio-esthéticien.",
    "11S13": "2027 : ajout pédicure-podologue, podo-orthésiste, orthoprothésiste, éducateur spécialisé, éducateur de jeunes enfants, animateur, moniteur d'auto-école, moniteur éducateur, éducateur sportif, ergonome, moniteur d'atelier, socio-esthéticien.",
    "05E02": "2027 : ajout de l'intervenant neuropsychologue.",
    "05S02": "2027 : ajout de l'intervenant neuropsychologue.",
    "11E10": "2027 : ajout de l'intervenant neuropsychologue.",
    "11E12": "2027 : ajout de l'intervenant neuropsychologue.",
    "11E13": "2027 : ajout de l'intervenant neuropsychologue.",
}

# Titres officiels des 11 chapitres CSAR (Guide CSAR 2027 V1, p. 6-7)
CSAR_CHAPTERS: list[dict[str, str]] = [
    {"code": "01", "label": "Fonctions cérébrales"},
    {"code": "02", "label": "Fonctions sensorielles et douleur"},
    {"code": "03", "label": "Fonctions de la voix et de la parole"},
    {"code": "04", "label": "Fonctions cardiaques, vasculaires et respiratoires"},
    {"code": "05", "label": "Fonctions digestives et nutrition"},
    {"code": "06", "label": "Fonctions génito-urinaires et reproductives"},
    {"code": "07", "label": "Fonctions de l'appareil locomoteur et liées au mouvement"},
    {"code": "08", "label": "Fonctions de la peau et des phanères"},
    {"code": "09", "label": "Appareillage"},
    {"code": "10", "label": "Éducation et information"},
    {"code": "11", "label": "Activités et participation"},
]


def read_xlsx_sheet(path: str, sheet_name: str) -> list[list[str]]:
    with zipfile.ZipFile(path, "r") as zf:
        shared: list[str] = []
        if "xl/sharedStrings.xml" in zf.namelist():
            sst = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in sst.findall(f"{NS_MAIN}si"):
                shared.append("".join(t.text or "" for t in si.iter(f"{NS_MAIN}t")))
        rels_root = ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
        rel_map = {rel.attrib["Id"]: rel.attrib["Target"].lstrip("/") for rel in rels_root}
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
            raise ValueError(f"Onglet introuvable : {sheet_name} dans {path}")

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
                    val = val.replace("_x001A_", "’")
                    val = re.sub(r"_x00[0-1][0-9A-Fa-f]_", "", val)
                    row_map[col_idx] = val.strip()
                if row_map:
                    max_col = max(row_map.keys())
                    rows.append([row_map.get(i, "") for i in range(max_col + 1)])
                elem.clear()
        return rows


def to_int(val: str) -> int | None:
    s = val.strip().replace(" ", "").replace("\xa0", "")
    if not s:
        return None
    try:
        return int(round(float(s.replace(",", "."))))
    except ValueError:
        return None


def build_cma_ccam() -> dict:
    rows = read_xlsx_sheet(os.path.join(ASSOC_DIR, "CMA_CCAM.xlsx"), "ccam")
    items = []
    for r in rows[1:]:
        if not r or not r[0]:
            continue
        code8 = r[0].strip().upper()
        code7 = code8[:7] if len(code8) == 8 and code8.endswith("0") else code8
        items.append({
            "code": code8,
            "code7": code7,
            "label": r[1] if len(r) > 1 else "",
            "liste": r[2] if len(r) > 2 else "9100",
        })
    return {"source": "CMA_CCAM.xlsx", "count": len(items), "items": items}


def build_fg_errors() -> dict:
    path = os.path.join(ASSOC_DIR, "FG_erreurs.TXT")
    items = []
    with open(path, "r", encoding="cp1252", errors="replace") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            parts = line.split("|")
            if len(parts) < 2:
                continue
            code = parts[0].strip()
            label = parts[1].strip()
            severity = parts[2].strip() if len(parts) > 2 else "Inconnu"
            items.append({
                "code": code,
                "label": label,
                "severity": severity,
                "blocking": severity.lower() == "bloquant",
            })
    return {"source": "FG_erreurs.TXT", "count": len(items), "items": items}


def _parse_code_list(raw: str) -> list[str]:
    if not raw:
        return []
    cleaned = raw.replace("\xa0", " ")
    return [tok for tok in re.split(r"[,;\s]+", cleaned) if re.match(r"^\d{2}[A-Z]\d{2}$", tok.upper())]


def build_csar_ref() -> dict:
    csar_path = os.path.join(CSAR_LATEST_DIR, "csar_infos.xlsx")
    v2027_path = os.path.join(CSAR_LATEST_DIR, "csar_fichier_associe.xlsx")

    # Données complémentaires 2026 (pondérations / transcodage CSARR détaillé avec intervenants)
    detail_rows = read_xlsx_sheet(csar_path, "transcodage_CSAR_détail")
    resume_rows = read_xlsx_sheet(csar_path, "transcodage_CSAR_résumé")
    interv_rows = read_xlsx_sheet(csar_path, "transcodage_intervenants")
    mod_2026_rows = read_xlsx_sheet(csar_path, "modulateur_modalite_extension")

    # Référentiel officiel CSAR 2027 (data/input/CSARR-CSAR/latest/csar_fichier_associe.xlsx)
    actes_2027 = read_xlsx_sheet(v2027_path, "actes")
    defs_2027 = read_xlsx_sheet(v2027_path, "def_acte_CSAR")
    mod_listes_2027 = read_xlsx_sheet(v2027_path, "mod_listes")
    mod_ref_2027 = read_xlsx_sheet(v2027_path, "modulateur_modalite_extension")
    tc_2027 = read_xlsx_sheet(v2027_path, "transcodage_CSARR_CSAR")
    inter_actes_2027 = read_xlsx_sheet(v2027_path, "inter_actes")
    excl_2027 = read_xlsx_sheet(v2027_path, "actes_exclusions")
    tc_mod_2027 = read_xlsx_sheet(v2027_path, "transcodage_modulateurs")

    pond_rows = read_xlsx_sheet(
        os.path.join(CSAR_LATEST_DIR, "csar_actes_ponderations_transcodage.xlsx"),
        "pond_csar_transcode",
    )
    spe_rows = read_xlsx_sheet(
        os.path.join(CSAR_LATEST_DIR, "csar_actes_listes_spe_transcodage.xlsx"),
        "Liste_gn_spe_csar",
    )

    # Agrège les codes CSARR par acte CSAR + liste d'intervenants (depuis CSAR_infos.xlsx)
    csarr_by_csar: dict[str, dict[str, dict]] = defaultdict(dict)
    for r in detail_rows[1:]:
        if len(r) < 6 or not r[0]:
            continue
        csar_code = r[0].strip().upper()
        interv = r[2].strip()
        csarr_code = r[4].strip().upper()
        csarr_lib = r[5].strip()
        comment = r[6].strip() if len(r) > 6 else ""
        if not csarr_code:
            continue
        rec = csarr_by_csar[csar_code].setdefault(
            csarr_code,
            {"code": csarr_code, "label": csarr_lib, "intervenants": set(), "comment": comment},
        )
        if interv:
            rec["intervenants"].add(interv)

    # Complète avec transcodage_CSARR_CSAR 2027
    for r in tc_2027[1:]:
        if len(r) < 4 or not r[0] or not r[2]:
            continue
        csarr_code = r[0].strip().upper()
        csarr_lib = r[1].strip()
        csar_code = r[2].strip().upper()
        if not re.match(r"^\d{2}[A-Z]\d{2}$", csar_code):
            continue
        csarr_by_csar[csar_code].setdefault(
            csarr_code,
            {"code": csarr_code, "label": csarr_lib, "intervenants": set(), "comment": ""},
        )

    # Métadonnées héritées du résumé (coll, commentaire)
    resume_meta: dict[str, dict[str, str]] = {}
    for r in resume_rows[1:]:
        if not r or not r[0]:
            continue
        code = r[0].strip().upper()
        resume_meta[code] = {
            "label": r[1].strip() if len(r) > 1 else "",
            "coll": r[2].strip() if len(r) > 2 else "",
            "comment": r[13].strip() if len(r) > 13 else "",
        }

    # Définitions, fonctions CIF, descriptions, actes apparentés 2027
    defs_by_code: dict[str, dict] = {}
    for r in defs_2027[1:]:
        if not r or not r[0]:
            continue
        code = r[0].strip().upper()
        defs_by_code[code] = {
            "label": r[1].strip() if len(r) > 1 else "",
            "definition": r[2].strip().replace("\xa0", " ") if len(r) > 2 else "",
            "cif": r[3].strip().replace("\xa0", " ") if len(r) > 3 else "",
            "related": _parse_code_list(r[4] if len(r) > 4 else ""),
            "description": r[5].strip().replace("\xa0", " ") if len(r) > 5 else "",
        }

    # Exclusions 2027
    excl_by_code: dict[str, list[str]] = {}
    for r in excl_2027[1:]:
        if len(r) >= 4 and r[0] and r[3]:
            code = r[0].strip().upper()
            excl_by_code[code] = _parse_code_list(r[3])

    # Modulateurs / modalités autorisés par acte (mod_listes 2027)
    mods_by_code: dict[str, dict] = {}
    tech_cols = [(8, "QM"), (9, "QI"), (10, "QF"), (11, "QS"), (12, "QQ"), (13, "QC")]
    for r in mod_listes_2027[1:]:
        if not r or not r[0]:
            continue
        code = r[0].strip().upper()
        def is_oui(idx: int) -> bool:
            return len(r) > idx and r[idx].strip().lower() == "oui"
        tech = [tag for idx, tag in tech_cols if is_oui(idx)]
        mods_by_code[code] = {
            "temps": is_oui(2),
            "L1": is_oui(3),
            "L2": is_oui(4),
            "L3": is_oui(5),
            "coll": is_oui(6),
            "pp": is_oui(7),
            "tech": tech,
            "nivTech": is_oui(15),
        }

    # Intervenants attendus par acte (inter_actes 2027)
    inter_labels: dict[str, str] = {}
    inter_by_code: dict[str, list[str]] = defaultdict(list)
    acts_count_by_inter: dict[str, int] = defaultdict(int)
    for r in inter_actes_2027[1:]:
        if len(r) < 5 or not r[0] or not r[2]:
            continue
        code = r[0].strip().upper()
        icode = r[2].strip()
        ilab = r[3].strip()
        if icode and ilab:
            inter_labels[icode] = ilab
        if r[4].strip() == "1":
            inter_by_code[code].append(icode)
            acts_count_by_inter[icode] += 1

    intervenants_list = [
        {"code": c, "label": inter_labels[c], "actsCount": acts_count_by_inter.get(c, 0)}
        for c in sorted(inter_labels.keys(), key=lambda x: (int(x) if x.isdigit() else 999, x))
    ]

    # Pondérations par acte CSAR
    pond_by_csar: dict[str, list[dict]] = defaultdict(list)
    for r in pond_rows[1:]:
        if len(r) < 5 or not r[0]:
            continue
        code = r[0].strip().upper()
        pond_by_csar[code].append({
            "coll": r[2].strip(),
            "intervenant": r[3].strip(),
            "points": to_int(r[4]) or 0,
            "modTps": len(r) > 5 and r[5].lower() == "x",
            "modL1": len(r) > 6 and r[6].lower() == "x",
            "modL2": len(r) > 7 and r[7].lower() == "x",
            "modL3": len(r) > 8 and r[8].lower() == "x",
        })

    # Listes GN spécialisées par acte CSAR (avec règles d'intervenant et exceptions sans_objet)
    gn_by_csar: dict[str, set[str]] = defaultdict(set)
    # Clé: (code_csar, acte_coll, libelle_GN_liste) -> dict
    raw_rules: dict[tuple[str, str, str], dict] = {}
    for r in spe_rows[1:]:
        if len(r) < 5 or not r[0]:
            continue
        code = r[0].strip().upper()
        acte_coll = r[2].strip() if len(r) > 2 else ""
        interv = r[3].strip() if len(r) > 3 else "00"
        gn_raw = r[4].strip() if len(r) > 4 else ""
        gn_list_label = r[5].strip() if len(r) > 5 else ""
        if not gn_list_label:
            continue
        key = (code, acte_coll, gn_list_label)
        rule = raw_rules.setdefault(
            key,
            {
                "gnListLabel": gn_list_label,
                "acteColl": acte_coll,
                "gns": set(),
                "includeAll": False,
                "includeIntervenants": set(),
                "excludeIntervenants": set(),
            },
        )
        if gn_raw.lower() == "sans_objet":
            if interv and interv != "00":
                rule["excludeIntervenants"].add(interv)
            continue

        for gn in re.split(r"[;,\s]+", gn_raw):
            if re.match(r"^\d{4}$", gn):
                gn_by_csar[code].add(gn)
                rule["gns"].add(gn)
            elif gn.lower() in ("tous_04", "tous_05"):
                rule["gns"].add(gn.lower())
        if interv == "00":
            rule["includeAll"] = True
        elif interv:
            rule["includeIntervenants"].add(interv)

    gn_rules_by_csar: dict[str, list[dict]] = defaultdict(list)
    for (code, _, _), rule in sorted(raw_rules.items()):
        if not rule["gns"]:
            continue
        gn_rules_by_csar[code].append({
            "gnListLabel": rule["gnListLabel"],
            "acteColl": rule["acteColl"],
            "gns": sorted(rule["gns"]),
            "includeAll": rule["includeAll"],
            "includeIntervenants": sorted(rule["includeIntervenants"]),
            "excludeIntervenants": sorted(rule["excludeIntervenants"]),
        })

    # Construit la fiche complète pour les 146 actes officiels CSAR 2027
    acts = []
    for r in actes_2027[1:]:
        if not r or not r[0]:
            continue
        code = r[0].strip().upper()
        label = r[1].strip() if len(r) > 1 else ""
        related = _parse_code_list(r[2] if len(r) > 2 else "")
        d = defs_by_code.get(code, {})
        meta = resume_meta.get(code, {})
        if not related and d.get("related"):
            related = d["related"]

        mappings = []
        for m in csarr_by_csar.get(code, {}).values():
            mappings.append({
                "code": m["code"],
                "label": m["label"],
                "intervenants": sorted(m["intervenants"]),
                "comment": m["comment"],
            })
        mappings.sort(key=lambda x: x["code"])

        act_type = code[2] if len(code) >= 3 else ""
        chapter = code[:2] if len(code) >= 2 else ""
        mod_flags = mods_by_code.get(code, {
            "temps": False,
            "L1": False,
            "L2": False,
            "L3": False,
            "coll": False,
            "pp": False,
            "tech": [],
            "nivTech": False,
        })

        acts.append({
            "code": code,
            "chapter": chapter,
            "type": act_type,
            "label": label or d.get("label") or meta.get("label", ""),
            "coll": meta.get("coll", "1" if mod_flags["coll"] else "0"),
            "comment": meta.get("comment", ""),
            "definition": d.get("definition", ""),
            "cif": d.get("cif", ""),
            "description": d.get("description", ""),
            "related": related,
            "exclusions": excl_by_code.get(code, []),
            "mods": mod_flags,
            "intervenants": sorted(set(inter_by_code.get(code, [])), key=lambda x: (int(x) if x.isdigit() else 999, x)),
            "csarr": mappings,
            "ponderations": pond_by_csar.get(code, []),
            "gnSpe": sorted(gn_by_csar.get(code, set())),
            "gnSpeRules": gn_rules_by_csar.get(code, []),
            "note2027": CSAR_2027_UPDATES.get(code, ""),
        })

    # Index de pondération modulateurs 2026 pour enrichir la table 2027
    def _norm_niv(v: str) -> str:
        s = v.strip().lower()
        return "" if s in ("", "non applicable", "non accepté", "non accepte") else s

    mod_pond_map: dict[tuple[str, str, str], tuple[int | None, int | None, int | None]] = {}
    for r in mod_2026_rows[1:]:
        if len(r) < 5 or not r[0]:
            continue
        key = (r[1].strip().lower(), r[2].strip().upper(), _norm_niv(r[3]))
        mod_pond_map[key] = (
            to_int(r[5]) if len(r) > 5 else None,
            to_int(r[6]) if len(r) > 6 else None,
            to_int(r[7]) if len(r) > 7 else None,
        )

    intervenants = []
    for r in interv_rows[1:]:
        if not r or not r[0]:
            continue
        intervenants.append({
            "csar": r[0].strip(),
            "csarr": r[1].strip() if len(r) > 1 else "",
        })

    modulateurs = []
    for r in mod_ref_2027[1:]:
        if len(r) < 5 or not r[0]:
            continue
        key = (r[1].strip().lower(), r[2].strip().upper(), _norm_niv(r[3]))
        pond, maj_ind, maj_coll = mod_pond_map.get(key, (None, None, None))
        modulateurs.append({
            "type": r[0].strip(),
            "variable": r[1].strip(),
            "modalite": r[2].strip(),
            "niveau": r[3].strip(),
            "label": r[4].strip(),
            "pond": pond,
            "majInd": maj_ind,
            "majColl": maj_coll,
        })

    modulateurs_transcodage = []
    for r in tc_mod_2027[1:]:
        if not r or not r[0]:
            continue
        modulateurs_transcodage.append({
            "type": r[0].strip(),
            "csarrCode": r[1].strip() if len(r) > 1 else "",
            "csarrLabel": r[2].strip() if len(r) > 2 else "",
            "csarCode": r[3].strip() if len(r) > 3 else "",
            "csarLabel": r[4].strip() if len(r) > 4 else "",
        })

    return {
        "source": "CSARR-CSAR/latest (CSAR 2027 + transcodage & pondérations 2026)",
        "deadlineCsarr": "2027-06-27",
        "actsCount": len(acts),
        "chapters": CSAR_CHAPTERS,
        "intervenantsList": intervenants_list,
        "acts": acts,
        "intervenants": intervenants,
        "modulateurs": modulateurs,
        "modulateursTranscodage": modulateurs_transcodage,
    }


def build_gme_ref() -> dict:
    # 1. GN tests
    gn_rows = read_xlsx_sheet(os.path.join(ASSOC_DIR, "GN_liste_tests.xlsx"), "GN_listes_test")
    gn_tests = []
    for r in gn_rows[1:]:
        if len(r) < 6 or not r[0]:
            continue
        gn_tests.append({
            "cm": r[0].strip(),
            "order": to_int(r[1]) or 0,
            "test1": r[2].strip(),
            "test2": r[3].strip(),
            "gnLabel": r[4].strip(),
            "gn": r[5].strip(),
        })

    # 2. GR seuils
    gr_rows = read_xlsx_sheet(os.path.join(ASSOC_DIR, "GR_infos.xlsx"), "seuils_et_groupe")
    gr_thresholds = []
    for r in gr_rows[2:]:
        if not r or not re.match(r"^\d{4}$", r[0].strip()):
            continue
        def flag(idx: int) -> bool:
            return len(r) > idx and r[idx].strip().lower() == "oui"
        gr_thresholds.append({
            "gn": r[0].strip(),
            "label": r[16].strip() if len(r) > 16 else "",
            "hcSpe": flag(1),
            "hcGlob": flag(2),
            "hcAutres": flag(3),
            "hcPed": flag(4),
            "hcSeuilSejourSpe": to_int(r[5]) if len(r) > 5 else None,
            "hcSeuilJourSpe": to_int(r[6]) if len(r) > 6 else None,
            "hcSeuilSejourGlob": to_int(r[7]) if len(r) > 7 else None,
            "hcSeuilJourGlob": to_int(r[8]) if len(r) > 8 else None,
            "htpTresIntense": flag(9),
            "htpIntense": flag(10),
            "htpModeree": flag(11),
            "htpIndiff": flag(12),
            "htpPed": flag(13),
            "htpSeuilBas": to_int(r[14]) if len(r) > 14 else None,
            "htpSeuilHaut": to_int(r[15]) if len(r) > 15 else None,
        })

    # 3. GL règles (lignes 3+ après double en-tête)
    gl_rows = read_xlsx_sheet(os.path.join(ASSOC_DIR, "GL_infos.xlsx"), "regles")
    gl_rules = []
    for r in gl_rows[2:]:
        if not r or not re.match(r"^\d{4}[A-Z]$", r[0].strip()):
            continue
        def col(idx: int) -> str:
            return r[idx].strip() if len(r) > idx else ""
        gl_rules.append({
            "gr": col(0),
            "age": {
                "0_3": col(1),
                "4_12": col(2),
                "13_17": col(3),
                "18_60": col(4),
                "61_70": col(5),
                "71_75": col(6),
                "76_80": col(7),
                "81_85": col(8),
                "86_plus": col(9),
            },
            "cog": {
                "2_6": col(10),
                "7_8": col(11),
            },
            "phy": {
                "4_8": col(12),
                "9_12": col(13),
                "13_16": col(14),
            },
            "chir": {
                "sans": col(15),
                "avec": col(16),
            },
            "combined": col(17).lower() == "oui",
            "nbLevels": to_int(col(18)) or 1,
        })

    # 4. Actes spéciaux CSAR par GN (résumé compact)
    spe_rows = read_xlsx_sheet(
        os.path.join(CSAR_LATEST_DIR, "csar_actes_listes_spe_transcodage.xlsx"),
        "Liste_gn_spe_csar",
    )
    spe_by_gn: dict[str, list[str]] = defaultdict(list)
    seen_pair = set()
    for r in spe_rows[1:]:
        if len(r) < 5 or not r[0]:
            continue
        code = r[0].strip().upper()
        lib = r[1].strip()
        for gn in re.split(r"[;,\s]+", r[4].strip()):
            if re.match(r"^\d{4}$", gn):
                key = (gn, code)
                if key not in seen_pair:
                    seen_pair.add(key)
                    spe_by_gn[gn].append(f"{code} · {lib}")

    return {
        "source": "GN_liste_tests.xlsx, GR_infos.xlsx, GL_infos.xlsx, CSARR-CSAR/latest/csar_actes_listes_spe_transcodage.xlsx",
        "gnTests": gn_tests,
        "grThresholds": gr_thresholds,
        "glRules": gl_rules,
        "speActsCountByGn": {k: len(v) for k, v in sorted(spe_by_gn.items())},
        "speActsByGn": {k: sorted(v) for k, v in sorted(spe_by_gn.items())},
    }


def write_json(name: str, payload: dict) -> None:
    out_path = os.path.join(OUT_DIR, name)
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    kb = os.path.getsize(out_path) / 1024
    print(f"Written {name}: {kb:.1f} KB")


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    write_json("cma_ccam.json", build_cma_ccam())
    write_json("fg_errors.json", build_fg_errors())
    write_json("csar_ref.json", build_csar_ref())
    write_json("gme_ref.json", build_gme_ref())


if __name__ == "__main__":
    main()
