"""
Lecture du RHS groupé SMR – positions de Formats_rhs_groupe.xlsx (format M1D) + ancien format M1C.
Positions 1-indexées inclusives (colonnes Début/Fin du format ATIH).
"""
from __future__ import annotations
import datetime as dt
import pandas as pd

FIXED_FIELDS = [
    ("version_rhs_groupe", 11, 13), ("finess", 14, 22), ("version_rhs", 23, 25),
    ("num_sejour", 26, 32), ("nas", 33, 52), ("version_classif", 53, 54),   # nas = NDA (n° administratif de séjour)
    ("gme", 55, 61),                      # CM(2) + GN(2) + intensité(1) + lourdeur(1) + sévérité(1)
    ("code_retour", 62, 64), ("indic_erreur", 65, 65),
    ("date_debut_sejour", 66, 73), ("date_fin_sejour", 74, 81), ("date_naissance", 82, 89),
    ("sexe", 90, 90), ("cp", 91, 95), ("type_hospit", 96, 96),
    ("date_entree_um", 97, 104), ("mode_entree", 105, 105), ("provenance", 106, 106),
    ("date_sortie_um", 107, 114), ("mode_sortie", 115, 115), ("destination", 116, 116),
    ("semaine", 117, 122), ("jours_semaine", 123, 127), ("jours_we", 128, 129),
    ("um", 130, 133), ("type_autorisation_um", 134, 136), ("date_intervention", 137, 144),
    ("mmp", 153, 160), ("ae", 161, 168),
    ("dep_habillage", 169, 169), ("dep_deplacement", 170, 170), ("dep_alimentation", 171, 171),
    ("dep_continence", 172, 172), ("dep_comportement", 173, 173), ("dep_relation", 174, 174),
    ("n_das", 175, 176), ("n_csarr", 177, 179), ("n_csar", 180, 182), ("n_ccam", 183, 184),
    ("poursuite_projet", 185, 185), ("lits_dedies", 187, 188), ("unite_specifique", 189, 190),
]
FIXED_FIELDS_M1C = [("n_csarr", 177, 179), ("n_ccam", 180, 181), ("poursuite_projet", 182, 182),
                    ("lits_dedies", 184, 185), ("unite_specifique", 186, 187)]
DEP_VARS = ["dep_habillage", "dep_deplacement", "dep_alimentation", "dep_continence", "dep_comportement", "dep_relation"]
DEP_PHY = ["dep_habillage", "dep_deplacement", "dep_alimentation", "dep_continence"]
DEP_COG = ["dep_comportement", "dep_relation"]
LEN_DAS, LEN_CSARR, LEN_CSAR, LEN_CCAM = 8, 35, 30, 23
TYPE_HOSPIT = {"1": "HC", "2": "HDJ", "3": "HDN", "4": "Séances"}
INTENSITE_HC = ["S", "T", "U", "P"]            # P = pédiatrie
INTENSITE_HDJ = ["I", "J", "K", "L", "H"]      # H = pédiatrie
LOURDEUR = ["A", "B", "C"]
SEVERITE_HC = ["1", "2"]
JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"]

# Dernière semaine ISO de chaque mois PMSI (M1..M12), calendrier ATIH. À compléter chaque année.
CALENDRIER_PMSI = {2026: [5, 9, 13, 17, 22, 26, 31, 35, 39, 44, 48, 53]}


def _date(s):
    s = s.strip()
    if len(s) != 8 or not s.isdigit():
        return None
    try:
        return dt.date(int(s[4:]), int(s[2:4]), int(s[:2]))
    except ValueError:
        return None


def _int(s):
    s = s.strip()
    return int(s) if s.isdigit() else 0


def _derniere_semaine(annee):
    return dt.date(annee, 12, 28).isocalendar()[1]


def _fins_mois(annee):
    if annee in CALENDRIER_PMSI:
        return CALENDRIER_PMSI[annee]
    fins = []
    for m in range(1, 13):
        d = dt.date(annee, m, 1)
        fin = (pd.Timestamp(d) + pd.offsets.MonthEnd(0)).date()
        jeudi = fin - dt.timedelta(days=(fin.weekday() - 3) % 7)
        fins.append(jeudi.isocalendar()[1] if m < 12 else _derniere_semaine(annee))
    return fins


def mois_pmsi(lundi):
    an, sem, _ = lundi.isocalendar()
    for m, fin in enumerate(_fins_mois(an), start=1):
        if sem <= fin:
            return an, m
    return an, 12


def bornes_mois_pmsi(annee, mois):
    fins = _fins_mois(annee)
    debut = 1 if mois == 1 else fins[mois - 2] + 1
    return dt.date.fromisocalendar(annee, debut, 1), dt.date.fromisocalendar(annee, fins[mois - 1], 7)


def bornes_annee_pmsi(annee):
    return dt.date.fromisocalendar(annee, 1, 1), dt.date.fromisocalendar(annee, _derniere_semaine(annee), 7)


def parse_line(line, rid):
    r = {k: line[a - 1:b].strip() for k, a, b in FIXED_FIELDS}
    r["rid"] = rid
    entete = 190
    if r["version_rhs_groupe"] == "M1C":
        for k, a, b in FIXED_FIELDS_M1C:
            r[k] = line[a - 1:b].strip()
        r["n_csar"] = "0"
        entete = 187
    for k in ("n_das", "n_csarr", "n_csar", "n_ccam"):
        r[k] = _int(r[k])
    r["longueur"] = len(line)
    r["longueur_attendue"] = entete + LEN_DAS * r["n_das"] + LEN_CSARR * r["n_csarr"] + LEN_CSAR * r["n_csar"] + LEN_CCAM * r["n_ccam"]
    g = r["gme"]
    r["cm"], r["gn"], r["intensite"], r["lourdeur"], r["severite"] = g[0:2], g[0:4], g[4:5], g[5:6], g[6:7]
    r["mode_hospit"] = TYPE_HOSPIT.get(r["type_hospit"], "Inconnu")
    for k in ("date_debut_sejour", "date_fin_sejour", "date_naissance", "date_entree_um", "date_sortie_um", "date_intervention"):
        r[k] = _date(r[k])
    sem = r["semaine"]
    r["lundi"] = None
    if len(sem) == 6 and sem.isdigit():
        try:
            r["lundi"] = dt.date.fromisocalendar(int(sem[2:]), int(sem[:2]), 1)
        except ValueError:
            pass
    if r["lundi"]:
        r["annee_pmsi"], r["mois_pmsi"] = mois_pmsi(r["lundi"])
        r["num_semaine"] = int(sem[:2])
    else:
        r["annee_pmsi"] = r["mois_pmsi"] = r["num_semaine"] = None
    jours = (r["jours_semaine"] + r["jours_we"]).ljust(7, "0")
    r["presence"] = jours
    r["nb_jours"] = jours.count("1")          # HC : présence à minuit (JP) ; HDJ : venues
    r["nb_jours_lv"] = jours[:5].count("1")   # lundi → vendredi
    r["nb_jours_we"] = jours[5:].count("1")
    dn, dd = r["date_naissance"], r["date_debut_sejour"]
    r["age"] = (dd.year - dn.year - ((dd.month, dd.day) < (dn.month, dn.day))) if dn and dd else None
    r["erreur_groupage"] = r["code_retour"] != "000" or r["indic_erreur"] not in ("0", "")
    base = {"rid": rid}
    pos, das, csarr, csar, ccam = entete, [], [], [], []
    for _ in range(r["n_das"]):
        das.append({**base, "das": line[pos:pos + 8].strip()}); pos += LEN_DAS
    for _ in range(r["n_csarr"]):
        b = line[pos:pos + LEN_CSARR].ljust(LEN_CSARR)
        csarr.append({**base, "code": b[0:7].strip(), "appareillage": b[7:10].strip(), "mod_lieu": b[10:12].strip(),
                      "mod_patient": b[12:14].strip(), "mod_technicite": b[14:16].strip(), "intervenant": b[16:18].strip(),
                      "module_niveau": b[18:19].strip(), "nb_realisations": _int(b[19:21]), "date_realisation": _date(b[21:29]),
                      "nb_patients": _int(b[29:31]), "nb_intervenants": _int(b[31:33]), "ext_doc": b[33:35].strip()})
        pos += LEN_CSARR
    for _ in range(r["n_csar"]):
        b = line[pos:pos + LEN_CSAR].ljust(LEN_CSAR)
        csar.append({**base, "code": b[0:5].strip(), "mod_lieu": b[5:7].strip(), "mod_temps": b[7:9].strip(),
                     "mod_technicite": b[9:11].strip(), "module_niveau": b[11:12].strip(), "intervenant": b[12:14].strip(),
                     "collectif": b[14:15].strip(), "pluripro": b[15:16].strip(), "nb_realisations": _int(b[16:18]),
                     "date_realisation": _date(b[18:26]), "ext_doc": b[26:28].strip()})
        pos += LEN_CSAR
    for _ in range(r["n_ccam"]):
        b = line[pos:pos + LEN_CCAM].ljust(LEN_CCAM)
        ccam.append({**base, "date_realisation": _date(b[0:8]), "code": b[8:15].strip(), "ext_pmsi": b[15:18].strip(),
                     "phase": b[18:19].strip(), "activite": b[19:20].strip(), "ext_doc": b[20:21].strip(),
                     "nb_realisations": _int(b[21:23])})
        pos += LEN_CCAM
    return r, das, csarr, csar, ccam


def parse_rhs(content):
    if isinstance(content, bytes):
        try:
            text = content.decode("utf-8-sig")
        except UnicodeDecodeError:
            text = content.decode("latin-1")
    else:
        text = content.lstrip("\ufeff")
    out = {k: [] for k in ("rhs", "das", "csarr", "csar", "ccam")}
    for i, line in enumerate(text.splitlines(), start=1):
        if len(line.strip()) < 100:
            continue
        r, d, c, s, m = parse_line(line.rstrip("\r\n"), str(i))
        out["rhs"].append(r); out["das"] += d; out["csarr"] += c; out["csar"] += s; out["ccam"] += m
    return {k: pd.DataFrame(v) for k, v in out.items()}
