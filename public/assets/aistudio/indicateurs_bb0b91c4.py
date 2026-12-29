"""Règles PMSI SMR (Manuel des GME 2026, vol. 1) appliquées au tableau de bord."""
from __future__ import annotations
from collections import Counter
import pandas as pd
from rhs_parser import INTENSITE_HC, INTENSITE_HDJ, LOURDEUR, SEVERITE_HC, JOURS

ORDRE_INT = {k: i for i, k in enumerate(INTENSITE_HC)}


def _gme_sejour(g):
    g = g.sort_values("lundi")
    ok = g[~g["erreur_groupage"]]
    if ok.empty:
        return None
    dix = list(ok["gn"].head(10))                       # GN majoritaire sur les 10 premiers RHS
    cnt = Counter(dix); maxi = max(cnt.values())
    gn = next(x for x in dix if cnt[x] == maxi)           # égalité → 1er rencontré
    ci = Counter(ok["intensite"]); mi = max(ci.values())
    intensite = max((k for k, v in ci.items() if v == mi), key=lambda k: ORDRE_INT.get(k, -1))
    lourdeur = max(ok["lourdeur"], key=lambda k: LOURDEUR.index(k) if k in LOURDEUR else -1)
    severite = max(ok["severite"], key=lambda k: SEVERITE_HC.index(k) if k in SEVERITE_HC else -1)
    det = ok.groupby("gme", sort=False).agg(n=("gme", "size"), sem=("num_semaine", lambda s: ", ".join(f"S{int(x):02d}" for x in s)))
    return {"gn_sej": gn, "cm_sej": gn[:2], "intensite_sej": intensite, "lourdeur_sej": lourdeur, "severite_sej": severite,
            "gme_sej": f"{gn}{intensite}{lourdeur}{severite}", "nb_gme_distincts": ok["gme"].nunique(),
            "detail_gme": " | ".join(f"{k} : {r.n} RHS ({r.sem})" for k, r in det.iterrows()),
            "nb_rhs": len(g), "jp_sejour": int(g["nb_jours"].sum()), "jp_lv_sejour": int(g["nb_jours_lv"].sum()),
            "jp_we_sejour": int(g["nb_jours_we"].sum()), "age": g["age"].dropna().min() if g["age"].notna().any() else None,
            "date_debut_sejour": g["date_debut_sejour"].dropna().min(), "date_fin_sejour": g["date_fin_sejour"].dropna().max(),
            "nas": g["nas"].iloc[0], "premiere_semaine": g["lundi"].min()}


def sejours_hc(rhs):
    hc = rhs[rhs["mode_hospit"] == "HC"]
    rows = []
    for (f, n), g in hc.groupby(["finess", "num_sejour"]):
        d = _gme_sejour(g)
        if d:
            rows.append({"finess": f, "num_sejour": n, **d})
    s = pd.DataFrame(rows)
    if not s.empty:
        s["gme_heterogene"] = s["nb_gme_distincts"] > 1
    return s


def detail_heterogenes(rhs, sej):
    """Une ligne par (séjour, GME) : nombre de RHS et semaines concernées."""
    h = sej[sej["gme_heterogene"]][["finess", "num_sejour", "nas", "gme_sej"]]
    r = rhs[(rhs["mode_hospit"] == "HC") & ~rhs["erreur_groupage"]].merge(h, on=["finess", "num_sejour"], suffixes=("", "_s"))
    r = r.sort_values("lundi")
    d = r.groupby(["finess", "num_sejour", "nas", "gme_sej", "gme"], sort=False).agg(
        nb_rhs=("rid", "count"), semaines=("semaine", lambda s: ", ".join(f"S{x[:2]}-{x[2:]}" for x in s))).reset_index()
    return d.rename(columns={"gme_sej": "GME séjour", "gme": "GME du RHS", "nas": "NDA"})


# ------------------------------------------------------------------ scores de réadaptation (vol. 1 §3.3.2 et §3.4)
def scores_hc(sej, actes, rhs, spe):
    """Scores RR global et spécialisé au séjour (tous les actes du séjour) et par jour (÷ JP lundi→vendredi)."""
    if sej.empty:
        return sej
    a = actes.merge(rhs[["rid", "finess", "num_sejour"]], on="rid")
    a = a.merge(sej[["finess", "num_sejour", "gn_sej"]], on=["finess", "num_sejour"])
    a["spe"] = [(g, c) in spe for g, c in zip(a["gn_sej"], a["code_csarr"])]
    glob = a.groupby(["finess", "num_sejour"])["score_rr"].sum().rename("rr_glob_sejour")
    spec = a[a["spe"]].groupby(["finess", "num_sejour"])["score_rr"].sum().rename("rr_spe_sejour")
    s = sej.merge(glob, on=["finess", "num_sejour"], how="left").merge(spec, on=["finess", "num_sejour"], how="left")
    s[["rr_glob_sejour", "rr_spe_sejour"]] = s[["rr_glob_sejour", "rr_spe_sejour"]].fillna(0.0)
    den = s["jp_lv_sejour"].where(s["jp_lv_sejour"] > 0, s["jp_we_sejour"])
    den = den.where(den > 0)
    s["rr_glob_jour"] = (s["rr_glob_sejour"] / den).round(1)
    s["rr_spe_jour"] = (s["rr_spe_sejour"] / den).round(1)
    s["rr_glob_par_jp"] = (s["rr_glob_sejour"] / s["jp_sejour"].where(s["jp_sejour"] > 0)).round(1)
    s["rr_spe_par_jp"] = (s["rr_spe_sejour"] / s["jp_sejour"].where(s["jp_sejour"] > 0)).round(1)
    s["intensite_calculee"] = [intensite_hc(r.gn_sej, r.age, r.rr_spe_sejour, r.rr_spe_jour, r.rr_glob_sejour, r.rr_glob_jour)
                               for r in s.itertuples()]
    s["concordance_intensite"] = s["intensite_calculee"] == s["intensite_sej"]
    return s


def _ge(x, seuil):
    return seuil is not None and x is not None and x == x and x >= seuil


def intensite_hc(gn, age, spe_s, spe_j, glob_s, glob_j):
    from referentiels import SEUILS_HC
    v = SEUILS_HC.get(gn)
    if not v:
        return "?"
    if age is not None and age == age and age < 18:
        if v["P"]: return "P"
        return "S" if v["S"] else ("T" if v["T"] else "U")
    if v["S"] and not v["T"] and not v["U"]:            # GN non subdivisé : spécialisée importante
        return "S"
    if v["S"] and _ge(spe_j, v["seuil_jour_spe"]) and _ge(spe_s, v["seuil_sej_spe"]):
        return "S"
    if v["T"] and _ge(glob_j, v["seuil_jour_glob"]) and _ge(glob_s, v["seuil_sej_glob"]):
        return "T"
    return "U"


def scores_hdj(rhs_hdj, actes):
    """HTP : score global par jour = Σ pondérations de la semaine ÷ jours de présence de la semaine."""
    from referentiels import SEUILS_HDJ
    rr = actes.groupby("rid")["score_rr"].sum()
    t = rhs_hdj.copy()
    t["rr_semaine"] = t["rid"].map(rr).fillna(0.0)
    t["rr_jour"] = (t["rr_semaine"] / t["nb_jours"].where(t["nb_jours"] > 0)).round(1)
    def cls(gn, age, x):
        v = SEUILS_HDJ.get(gn)
        if not v: return "?"
        if age is not None and age == age and age < 18:
            return "H" if v["H"] else ("I" if v["I"] else "L")
        if v["I"] or v["J"] or v["K"]:
            if _ge(x, v["seuil_haut"]): return "I"
            if _ge(x, v["seuil_bas"]): return "J"
            return "K"
        return "L"
    t["intensite_calculee"] = [cls(g, a, x) for g, a, x in zip(t["gn"], t["age"], t["rr_jour"])]
    t["concordance_intensite"] = t["intensite_calculee"] == t["intensite"]
    return t


def repartition(serie, ordre):
    s = serie.value_counts().reindex(ordre, fill_value=0)
    s = pd.concat([s, serie[~serie.isin(ordre)].value_counts()])
    out = pd.DataFrame({"modalité": s.index, "n": s.values})
    tot = out["n"].sum()
    out["%"] = (100 * out["n"] / tot).round(1) if tot else 0.0
    return out


def jours_presence(rhs):
    rec = []
    for rid, lundi, pres in rhs[["rid", "lundi", "presence"]].itertuples(index=False):
        if pd.isna(lundi):
            continue
        for k, f in enumerate(pres[:7]):
            if f == "1":
                rec.append((rid, lundi + pd.Timedelta(days=k), JOURS[k]))
    out = pd.DataFrame(rec, columns=["rid", "jour", "jour_semaine"])
    out["jour"] = pd.to_datetime(out["jour"]); out["rid"] = out["rid"].astype(object)
    return out


def derniere_journee(rhs):
    j = jours_presence(rhs[["rid", "lundi", "presence"]])
    return j["jour"].max() if not j.empty else None


def controles_qualite(rhs, sej):
    cols = ["mode_hospit", "finess", "num_sejour", "nas", "semaine", "gme", "code_retour", "anomalie"]
    err = rhs["erreur_groupage"]
    hc, hp = rhs["mode_hospit"] == "HC", rhs["mode_hospit"] == "HDJ"
    res = []
    def add(mask, lib):
        if mask.any():
            res.append(rhs[mask].assign(anomalie=lib)[cols])
    add(err, "Erreur de groupage (code retour ≠ 000)")
    add(rhs["longueur"] != rhs["longueur_attendue"], "Longueur d'enregistrement incohérente avec n1..n4")
    add(hc & ~rhs["intensite"].isin(INTENSITE_HC) & ~err, "Intensité HC hors S/T/U/P")
    add(hp & ~rhs["intensite"].isin(INTENSITE_HDJ) & ~err, "Intensité HDJ hors I/J/K/L/H")
    add(hp & ((rhs["lourdeur"] != "A") | (rhs["severite"] != "0")) & ~err, "HDJ : lourdeur ≠ A ou sévérité ≠ 0")
    add(hc & ~rhs["lourdeur"].isin(LOURDEUR) & ~err, "Lourdeur HC hors A/B/C")
    add(rhs["lundi"].isna(), "N° de semaine invalide")
    add((rhs["nb_jours"] == 0) & hp, "HDJ : RHS sans venue")
    add(hp & (rhs["presence"].str[5:7].str.contains("1")), "HDJ : venue pointée un samedi ou un dimanche (HDJ fermé le week-end)")
    out = pd.concat(res) if res else pd.DataFrame(columns=cols)
    if sej is not None and not sej.empty:
        s = sej.dropna(subset=["date_debut_sejour", "date_fin_sejour"])
        s = s[s["premiere_semaine"] <= s["date_debut_sejour"]]
        bad = s[s["jp_sejour"] != (s["date_fin_sejour"] - s["date_debut_sejour"]).dt.days]
        if len(bad):
            out = pd.concat([out, bad.assign(mode_hospit="HC", semaine="", gme=bad["gme_sej"], code_retour="",
                anomalie="HC : JP du séjour ≠ nuitées (fin − début) – permissions/transferts ?")[cols]])
    return out.rename(columns={"nas": "NDA", "mode_hospit": "type d'hospit"})
