"""Référentiels ATIH 2026 : Manuel des GME (vol. 2 et 3), CoCoA, CCAM descriptive PMSI, ACTES_ponderations, ACTES_listes_SPE."""
from __future__ import annotations
import io, json
from pathlib import Path
import pandas as pd

REF = Path(__file__).parent / "referentiels"


def _json(nom):
    p = REF / nom
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}


GME = _json("ref_gme_2026.json")
CM_LIB, GN_LIB, GME_LIB = GME.get("cm", {}), GME.get("gn", {}), GME.get("gme", {})
SEUILS_HC, SEUILS_HDJ = GME.get("seuils_hc", {}), GME.get("seuils_hdj", {})
_CIM27 = _json("ref_cim10_2027.json")                  # CIM-10 FR 2027 à usage PMSI (source principale)
_COCOA = {k.replace(".", ""): v for k, v in _json("ref_cim10_cocoa_2026.json").items()
          if isinstance(v, str) and len(v.strip()) > 3 and not v.strip().isdigit()}   # complément CoCoA (libellés valides)
CIM = {**_COCOA, **_CIM27}
CCAM = _json("ref_ccam_2026.json")


def lib_cm(c): return f"{c} – {CM_LIB.get(c, '?')}"
def lib_gn(g): return f"{g} – {GN_LIB.get(g, '?')}"
def lib_gme(g): return GME_LIB.get(g, "")


def norm_cim(code):
    """M80.5 ≡ M805 : le point entre 3e et 4e caractère est facultatif ; marqueurs † * + retirés."""
    return str(code).upper().replace(".", "").replace("†", "").replace("*", "").strip()


_SUBDIV = _json("ref_cim10_2027_subdivisions.json") or []


def _subdiv(c, pos, cle):
    """Libellé d'une subdivision (5e/6e caractère) de la CIM-10 : table spécifique d'abord, table générale ensuite."""
    cat = c[:3]
    cand = [t for t in _SUBDIV if t["deb"] <= cat <= t["fin"] and t["pos"] == pos and (t.get("q4") in (None, c[3:4]))]
    cand.sort(key=lambda t: (bool(t.get("defaut")), t.get("q4") is None, t["deb"] != t["fin"]))
    for t in cand:
        if cle in t["sub"]:
            return t["sub"][cle]
    return None


def lib_cim(code):
    """Libellé CIM-10 unique quelle que soit la position (MMP, AE, DAS). CIM-10 FR 2027 PMSI, complétée par la CoCoA ;
    les codes étendus (5e/6e caractère) sont composés avec les subdivisions de la CIM-10."""
    c = norm_cim(code)
    if not c:
        return ""
    if c in CIM:
        return CIM[c]
    for k in range(len(c) - 1, 2, -1):
        if c[:k] in CIM:
            base, reste, parts, i = CIM[c[:k]], c[k:], [], k
            while i < len(c):
                if c[i] == "+":                      # caractère de remplissage ATIH (ex. F03.+0)
                    i += 1; continue
                lib2 = _subdiv(c, i + 1, c[i:i + 2]) if i + 2 <= len(c) else None
                if lib2:
                    parts.append(lib2); i += 2; continue
                lib1 = _subdiv(c, i + 1, c[i])
                if not lib1:
                    parts.append(f"[subdivision {c[i:]}]"); break
                parts.append(lib1); i += 1
            return base + " – " + ", ".join(parts)
    return ""


def lib_ccam(code, ext=""):
    return CCAM.get(f"{code}{ext}", CCAM.get(code, ""))


def _csv(nom, **kw):
    p = REF / nom
    return pd.read_csv(p, sep=";", **kw) if p.exists() else pd.DataFrame()


def seuils():
    rows = []
    for gn, v in SEUILS_HC.items():
        h = SEUILS_HDJ.get(gn, {})
        rows.append({"GN": gn, "Libellé": GN_LIB.get(gn, ""), "HC P": v["P"], "HC S": v["S"], "HC T": v["T"], "HC U": v["U"],
                     "Seuil séj spé": v["seuil_sej_spe"], "Seuil jour spé": v["seuil_jour_spe"],
                     "Seuil séj glob": v["seuil_sej_glob"], "Seuil jour glob": v["seuil_jour_glob"],
                     "HTP H": h.get("H"), "HTP I": h.get("I"), "HTP J": h.get("J"), "HTP K": h.get("K"), "HTP L": h.get("L"),
                     "HTP seuil haut (I)": h.get("seuil_haut"), "HTP seuil bas (J)": h.get("seuil_bas"), "Commentaire HC": v["commentaire"]})
    return pd.DataFrame(rows)


def ponderations():
    df = _csv("actes_ponderations.csv", dtype={"intervenant": str})
    if not df.empty:
        df["intervenant"] = df["intervenant"].str.zfill(2)
    return df


def intervenants():
    df = _csv("intervenants.csv", dtype=str)
    return dict(df.values) if not df.empty else {}


def actes_specialises():
    """Ensemble des couples (GN, code acte) spécialisés (ACTES_listes_SPE)."""
    df = _csv("actes_specialises_gn.csv", dtype=str)
    return set(zip(df["GN"], df["acte"])) if not df.empty else set()


def maj_ponderations(xlsx_bytes):
    x = pd.read_excel(io.BytesIO(xlsx_bytes), sheet_name=None)
    x["ponderations"].to_csv(REF / "actes_ponderations.csv", index=False, sep=";")
    if "modulateurs" in x:
        x["modulateurs"].to_csv(REF / "modulateurs.csv", index=False, sep=";")
    if "Intervenants" in x:
        iv = [str(x["Intervenants"].columns[0])] + list(x["Intervenants"].iloc[:, 0].astype(str))
        pd.DataFrame([(s[:2], s[3:].strip()) for s in iv], columns=["code", "libelle"]).to_csv(REF / "intervenants.csv", index=False, sep=";")
    return len(x["ponderations"])


def maj_listes_spe(xlsx_bytes):
    s = pd.read_excel(io.BytesIO(xlsx_bytes), sheet_name=None)
    t = s["total_liste"][["acte", "type_acte", "GN_liste", "libellé_GN_liste"]]
    g = s["gn_liste"].copy(); g["GN"] = g["GN"].astype(str).str.zfill(4)
    spe = g[["GN", "GN_liste"]].merge(t, on="GN_liste")[["GN", "acte", "type_acte", "libellé_GN_liste"]]
    spe.to_csv(REF / "actes_specialises_gn.csv", index=False, sep=";")
    return len(spe)


# ------------------------------------------------------------------ valorisation (Manuel des GME vol. 1, §3.3)
MAJ_LIEU = {"HW": (30, 5), "LJ": (30, 5), "L3": (30, 5), "XH": (60, 0)}   # (individuel, collectif)
CSAR_LIEU = {"L1": "HW", "L2": "XH", "L3": "L3"}                          # transcodage des modulateurs CSAR


def _poids(code, interv, pond):
    """Pondération du couple (code, intervenant) sinon (code, tous intervenants)."""
    p = pond.set_index(["code", "intervenant"])["ponderation_patient"]
    p = p[~p.index.duplicated()]
    k1 = pd.MultiIndex.from_arrays([code, interv])
    k0 = pd.MultiIndex.from_arrays([code, pd.Series("00", index=code.index)])
    w1 = pd.Series(p.reindex(k1).values, index=code.index)
    w0 = pd.Series(p.reindex(k0).values, index=code.index)
    return w1.fillna(w0), w1.notna() | w0.notna()


def valoriser_actes(csarr, csar, ccam, pond):
    """Table unique des actes de réadaptation valorisés (CSARR codés, CSAR transcodés, CCAM de réadaptation)."""
    cols = ["rid", "catalogue", "code", "code_csarr", "libelle", "type_acte", "intervenant", "mod_lieu", "mod_technicite",
            "nb_realisations", "date_realisation", "ponderation", "majoration", "score_rr", "pond_trouvee"]
    parts = []
    lib = pond.drop_duplicates("code").set_index("code") if not pond.empty else pd.DataFrame()
    pc = pond[pond["nomenclature"] == "CSARR"] if not pond.empty else pond
    if not csarr.empty:
        a = csarr.assign(catalogue="CSARR", code_csarr=csarr["code"], lieu=csarr["mod_lieu"])
        parts.append(a)
    if not csar.empty:
        tr = _csv("transcodage_csar_csarr.csv", dtype=str)
        b = csar.copy()
        b["coll"] = b["collectif"].replace("", "0")
        m1 = tr[tr["collectif"] != "0 ou 1"].set_index(["code_csar", "collectif"])["code_csarr"]
        m1 = m1[~m1.index.duplicated()]
        m2 = tr.drop_duplicates("code_csar").set_index("code_csar")["code_csarr"]
        k = pd.MultiIndex.from_arrays([b["code"], b["coll"]])
        b["code_csarr"] = pd.Series(m1.reindex(k).values, index=b.index).fillna(b["code"].map(m2)).fillna("")
        b["lieu"] = b["mod_lieu"].map(CSAR_LIEU).fillna("")
        parts.append(b.assign(catalogue="CSAR"))
    out = pd.concat(parts, ignore_index=True) if parts else pd.DataFrame()
    if not out.empty and not pc.empty:
        out["intervenant"] = out["intervenant"].astype(str).str.zfill(2)
        w, trouve = _poids(out["code_csarr"], out["intervenant"], pc)
        out["ponderation"] = w.fillna(0.0).astype(float)
        out["pond_trouvee"] = trouve
        out["libelle"] = out["code_csarr"].map(lib["liblong"]).fillna("")
        out["type_acte"] = out["code_csarr"].map(lib["type"]).fillna("")
        coll = out["type_acte"].eq("C") | out.get("coll", pd.Series("", index=out.index)).eq("1")
        maj = pd.Series(0.0, index=out.index)
        for mod, (ind, col) in MAJ_LIEU.items():
            elig = out["code_csarr"].map(lib[f"mod_{mod}"]).notna() if f"mod_{mod}" in lib else pd.Series(False, index=out.index)
            m = out["lieu"].eq(mod) & elig & (out["ponderation"] > 0)      # intervenant non attendu : pas de majoration
            maj[m] = (col if mod != "XH" else 0) * coll[m] + ind * (~coll[m])
        out["majoration"] = maj
        out["score_rr"] = (out["ponderation"] + out["majoration"]) * out["nb_realisations"]
    if not ccam.empty and not pond.empty:
        pcc = pond[pond["nomenclature"] == "CCAM"].drop_duplicates("code").set_index("code")
        c = ccam[ccam["code"].isin(pcc.index)].copy()
        if len(c):
            c = c.assign(catalogue="CCAM", code_csarr=c["code"], intervenant="10", mod_lieu="", mod_technicite="",
                         libelle=c["code"].map(pcc["liblong"]), type_acte="CCAM", ponderation=c["code"].map(pcc["ponderation_patient"]).astype(float),
                         majoration=0.0, pond_trouvee=True)
            c["score_rr"] = c["ponderation"] * c["nb_realisations"]
            out = pd.concat([out, c], ignore_index=True)
    if out.empty:
        return pd.DataFrame(columns=cols)
    for c in cols:
        if c not in out:
            out[c] = ""
    return out[cols]
