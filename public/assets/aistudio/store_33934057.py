"""Stockage local SQLite. Un dépôt remplace les données du même FINESS + année PMSI (envoi cumulatif M1→Mn)."""
from __future__ import annotations
import sqlite3, datetime as dt
from pathlib import Path
import pandas as pd
from rhs_parser import parse_rhs

DB = Path(__file__).parent / "data" / "tdb_smr.sqlite"
TABLES = ("rhs", "das", "csarr", "csar", "ccam")
DATES = {"rhs": ["lundi", "date_debut_sejour", "date_fin_sejour", "date_entree_um", "date_sortie_um", "date_naissance", "date_intervention"],
         "csarr": ["date_realisation"], "csar": ["date_realisation"], "ccam": ["date_realisation"], "das": []}


def _con():
    DB.parent.mkdir(exist_ok=True)
    return sqlite3.connect(DB)


def _tables(con):
    return {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}


def deposer(nom_fichier, content, annee=None):
    p = parse_rhs(content)
    rhs = p["rhs"]
    if rhs.empty:
        raise ValueError("Aucun enregistrement RHS reconnu.")
    finess = rhs["finess"].mode()[0]
    if annee is None:
        annee = int(rhs["semaine"].str[2:].mode()[0])
    pref = f"{finess}|{annee}|"
    with _con() as con:
        existantes = _tables(con)
        for t in TABLES:
            if t in existantes:
                con.execute(f"DELETE FROM {t} WHERE finess=? AND annee=?", (finess, annee))
        for t in TABLES:
            df = p[t]
            if df.empty:
                continue
            df = df.assign(rid=pref + df["rid"], finess=finess, annee=annee)
            for c in DATES[t]:
                if c in df:
                    df[c] = df[c].astype(str).replace({"None": None, "NaT": None})
            if t == "rhs":
                df["fichier"] = nom_fichier
            try:
                df.to_sql(t, con, if_exists="append", index=False)
            except sqlite3.OperationalError:   # schéma d'une version antérieure : on recrée la table
                old = pd.read_sql(f"SELECT * FROM {t}", con)
                pd.concat([old, df]).to_sql(t, con, if_exists="replace", index=False)
        con.execute("CREATE TABLE IF NOT EXISTS depots (horodatage TEXT, fichier TEXT, finess TEXT, annee INT, nb_rhs INT)")
        con.execute("INSERT INTO depots VALUES (?,?,?,?,?)", (dt.datetime.now().isoformat(timespec="seconds"), nom_fichier, finess, annee, len(rhs)))
    return {"finess": finess, "annee": annee, "nb_rhs": len(rhs), "nb_sejours": rhs["num_sejour"].nunique(),
            "nb_csarr": len(p["csarr"]), "nb_csar": len(p["csar"]), "nb_ccam": len(p["ccam"])}


def charger():
    out = {t: pd.DataFrame() for t in TABLES}
    if not DB.exists():
        return out
    with _con() as con:
        existantes = _tables(con)
        for t in TABLES:
            if t in existantes:
                out[t] = pd.read_sql(f"SELECT * FROM {t}", con, parse_dates=DATES[t])
    r = out["rhs"]
    if not r.empty:
        r["erreur_groupage"] = r["erreur_groupage"].astype(bool)
        for c in ("num_sejour", "nas", "gme", "cm", "gn", "um", "severite", "intensite", "lourdeur", "mmp", "ae", "presence"):
            r[c] = r[c].fillna("").astype(str)
        if "nb_jours_lv" not in r:            # base créée avec une version antérieure
            r["nb_jours_lv"] = r["presence"].str[:5].str.count("1")
            r["nb_jours_we"] = r["presence"].str[5:7].str.count("1")
    for t in ("csarr", "csar", "ccam"):
        if not out[t].empty:
            for c in out[t].columns:
                if out[t][c].dtype == object:
                    out[t][c] = out[t][c].fillna("")
    return out


def jeux_charges():
    if not DB.exists():
        return pd.DataFrame(columns=["finess", "annee", "nb_rhs"])
    with _con() as con:
        if "rhs" not in _tables(con):
            return pd.DataFrame(columns=["finess", "annee", "nb_rhs"])
        return pd.read_sql("SELECT finess, annee, COUNT(*) AS nb_rhs FROM rhs GROUP BY finess, annee ORDER BY finess, annee", con)


def effacer(finess=None, annee=None):
    if not DB.exists():
        return
    with _con() as con:
        existantes = _tables(con)
        for t in TABLES:
            if t in existantes:
                if finess is None:
                    con.execute(f"DROP TABLE {t}")
                else:
                    con.execute(f"DELETE FROM {t} WHERE finess=? AND annee=?", (finess, int(annee)))
        con.execute("CREATE TABLE IF NOT EXISTS depots (horodatage TEXT, fichier TEXT, finess TEXT, annee INT, nb_rhs INT)")
        con.execute("INSERT INTO depots VALUES (?,?,?,?,?)",
                    (dt.datetime.now().isoformat(timespec="seconds"), "EFFACEMENT", finess or "TOUT", int(annee) if annee else None, 0))
    with _con() as con:
        con.execute("VACUUM")


def historique():
    if not DB.exists():
        return pd.DataFrame()
    with _con() as con:
        return pd.read_sql("SELECT * FROM depots ORDER BY horodatage DESC", con) if "depots" in _tables(con) else pd.DataFrame()
