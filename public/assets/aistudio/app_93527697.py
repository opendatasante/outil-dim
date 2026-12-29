"""Pilotage SMR – Groupe Runésens (source : RHS groupés). Lancement : streamlit run app.py"""
import datetime as dt
import pandas as pd
import plotly.express as px
import streamlit as st
from rhs_parser import (INTENSITE_HC, INTENSITE_HDJ, LOURDEUR, SEVERITE_HC, DEP_VARS, DEP_PHY, DEP_COG, JOURS,
                        bornes_mois_pmsi, bornes_annee_pmsi)
from indicateurs import (sejours_hc, detail_heterogenes, scores_hc, scores_hdj, repartition, controles_qualite,
                         jours_presence, derniere_journee)
import referentiels as R
import store

APP = "Pilotage SMR – Groupe Runésens"
st.set_page_config(page_title=APP, page_icon="📊", layout="wide")

ETAB = {"970404588": "Clinique Tamarins Ouest", "970410528": "Clinique Tamarins Sud", "980502868": "Clinique UHAJU"}
HDJ_SEUL = {"980502868"}
COUL = {"S": "#9dc3e6", "T": "#2e75b6", "U": "#1f4e79", "P": "#7030a0",
        "I": "#c5e0b4", "J": "#70ad47", "K": "#548235", "L": "#375623", "H": "#7030a0",
        "A": "#70ad47", "B": "#ffc000", "C": "#c00000", "0": "#7f7f7f", "1": "#2e75b6", "2": "#c00000",
        "HC": "#1f4e79", "HDJ": "#ed7d31"}
MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."]
LAB_DEP = {"dep_habillage": "Habillage/toilette", "dep_deplacement": "Déplacement", "dep_alimentation": "Alimentation",
           "dep_continence": "Continence", "dep_comportement": "Comportement", "dep_relation": "Communication"}
H15 = 35 * 16 + 3          # hauteur d'un tableau : 15 lignes visibles avant l'ascenseur
fmt = lambda n: f"{n:,.0f}".replace(",", " ")


@st.cache_data(show_spinner="Chargement des données et calcul des scores…")
def donnees(_v):
    d = store.charger()
    rhs = d["rhs"]
    d["sej"] = sejours_hc(rhs) if not rhs.empty else pd.DataFrame()
    d["actes"] = R.valoriser_actes(d["csarr"], d["csar"], d["ccam"], R.ponderations())
    if not d["sej"].empty:
        d["sej"] = scores_hc(d["sej"], d["actes"], rhs, R.actes_specialises())
    d["hdj"] = scores_hdj(rhs[rhs["mode_hospit"] == "HDJ"], d["actes"]) if not rhs.empty else pd.DataFrame()
    d["hist"] = store.historique()
    return d


# ---------- thème d'affichage (clair / foncé / système)
THEMES = {"Clair": "light", "Foncé": "dark", "Système": None}
with st.sidebar:
    _th = st.segmented_control("🎨 Thème", list(THEMES), default=st.session_state.get("theme_choisi", "Système"), key="theme_sel")
if _th and _th != st.session_state.get("theme_choisi", "Système"):
    st.session_state["theme_choisi"] = _th
    st._config.set_option("theme.base", THEMES[_th])
    st.rerun()

if "v" not in st.session_state:
    st.session_state.v = 0
D = donnees(st.session_state.v)
RHS, SEJ = D["rhs"], D["sej"]
INTERV = R.intervenants()

tabs = st.tabs(["📊 Tableau de bord", "📈 Évolution", "⏱️ Durée de séjour", "🗂️ CM & GN", "🏃 CSARR / CSAR", "🩻 CCAM",
                "🧍 Dépendance", "🩺 Diagnostics", "✅ Qualité", "📥 Dépôt / données"])
T_TDB, T_EVO, T_DMS, T_CMGN, T_CSARR, T_CCAM, T_DEP, T_DIAG, T_QUAL, T_DEPOT = tabs


def recharger():
    st.session_state.v += 1
    donnees.clear()
    st.rerun()


# =============================================================== DÉPÔT / EFFACEMENT
with T_DEPOT:
    st.subheader("Dépôt d'un fichier RHS groupé")
    st.caption("Le dépôt remplace les données du même FINESS et de la même année PMSI (envoi cumulatif M1→Mn).")
    fics = st.file_uploader("Fichier(s) RHS groupé (.txt)", type=["txt", "rhs"], accept_multiple_files=True)
    annee_forcee = st.number_input("Année PMSI (0 = détection automatique)", 0, 2100, 0)
    if fics and st.button("Intégrer", type="primary"):
        for f in fics:
            try:
                res = store.deposer(f.name, f.getvalue(), annee_forcee or None)
                st.success(f"{f.name} → {ETAB.get(res['finess'], res['finess'])} {res['annee']} : {fmt(res['nb_rhs'])} RHS, "
                           f"{fmt(res['nb_sejours'])} séjours, {fmt(res['nb_csarr'])} CSARR, {fmt(res['nb_csar'])} CSAR, {fmt(res['nb_ccam'])} CCAM")
            except Exception as e:
                st.error(f"{f.name} : {e}")
        recharger()
    st.divider()
    st.subheader("Données chargées")
    jeux = store.jeux_charges()
    if jeux.empty:
        st.info("Aucune donnée chargée.")
    else:
        st.dataframe(jeux.assign(etablissement=jeux["finess"].map(ETAB)), hide_index=True)
        st.markdown("**Effacer des données**")
        choix = st.selectbox("Jeu à effacer", ["Toutes les données"] + [f"{r.finess} | {r.annee} | {ETAB.get(r.finess, '')}" for r in jeux.itertuples()])
        conf = st.checkbox("Je confirme l'effacement définitif")
        if st.button("🗑️ Effacer", disabled=not conf):
            if choix == "Toutes les données":
                store.effacer()
            else:
                f, a, _ = choix.split(" | ")
                store.effacer(f, int(a))
            recharger()
    st.divider()
    st.subheader("Référentiels ATIH 2026")
    st.caption(f"Manuel des GME : {len(R.CM_LIB)} CM, {len(R.GN_LIB)} GN, {fmt(len(R.GME_LIB))} GME, seuils de {len(R.SEUILS_HC)} GN · "
               f"CoCoA : {fmt(len(R.CIM))} codes CIM-10 · CCAM descriptive PMSI : {fmt(len(R.CCAM))} codes · "
               f"Actes spécialisés : {fmt(len(R.actes_specialises()))} couples GN/acte")
    c1, c2 = st.columns(2)
    xl = c1.file_uploader("Mettre à jour ACTES_ponderations (.xlsx)", type=["xlsx"], key="up_pond")
    if xl and c1.button("Mettre à jour les pondérations"):
        c1.success(f"{R.maj_ponderations(xl.getvalue())} lignes chargées."); recharger()
    xs = c2.file_uploader("Mettre à jour ACTES_listes_SPE (.xlsx)", type=["xlsx"], key="up_spe")
    if xs and c2.button("Mettre à jour les listes d'actes spécialisés"):
        c2.success(f"{R.maj_listes_spe(xs.getvalue())} couples chargés."); recharger()
    if not D["hist"].empty:
        with st.expander("Historique des dépôts et effacements"):
            st.dataframe(D["hist"], hide_index=True)

if RHS.empty:
    with T_TDB:
        st.title(APP)
        st.info("Aucune donnée : déposez un fichier RHS dans l'onglet « Dépôt / données ».")
    st.stop()

# =============================================================== FILTRES
with st.sidebar:
    st.header(APP)
    st.subheader("Filtres")
    etabs = sorted(RHS["finess"].unique())
    etab = st.multiselect("Établissement", etabs, default=etabs, format_func=lambda x: ETAB.get(x, x))
    seul_hdj = bool(etab) and set(etab) <= HDJ_SEUL
    mode = st.radio("Mode d'hospitalisation", ["HDJ"] if seul_hdj else ["HC", "HDJ", "HC + HDJ"], horizontal=True)
    modes = ["HC", "HDJ"] if mode == "HC + HDJ" else [mode]
    st.divider()
    st.markdown("**Période PMSI (semaines complètes)**")
    type_p = st.radio("Type", ["Année", "Mois", "Cumul M1→Mn", "Semaine", "Entre 2 dates"], horizontal=True, label_visibility="collapsed")
    r_e = RHS[RHS["finess"].isin(etab)]
    annees = sorted(r_e["annee_pmsi"].dropna().astype(int).unique(), reverse=True) or [dt.date.today().year]
    der = r_e.sort_values("lundi").iloc[-1] if not r_e.empty else None
    if type_p == "Année":
        a = st.selectbox("Année PMSI", annees); d1, d2 = bornes_annee_pmsi(a); lib = f"Année {a}"
    elif type_p in ("Mois", "Cumul M1→Mn"):
        a = st.selectbox("Année PMSI", annees)
        md = int(der["mois_pmsi"]) if der is not None and int(der["annee_pmsi"]) == a else 12
        m = st.selectbox("Mois PMSI", range(1, 13), index=md - 1, format_func=lambda i: f"M{i} ({MOIS[i-1]})")
        d2 = bornes_mois_pmsi(a, m)[1]
        d1 = bornes_mois_pmsi(a, m)[0] if type_p == "Mois" else bornes_mois_pmsi(a, 1)[0]
        lib = f"M{m} {a}" if type_p == "Mois" else f"M1→M{m} {a}"
    elif type_p == "Semaine":
        a = st.selectbox("Année ISO", annees)
        nmax = dt.date(a, 12, 28).isocalendar()[1]
        sd = int(der["num_semaine"]) if der is not None and int(der["annee_pmsi"]) == a else 1
        w = st.number_input("N° de semaine", 1, nmax, min(sd, nmax))
        d1 = dt.date.fromisocalendar(a, w, 1); d2 = d1 + dt.timedelta(days=6); lib = f"S{w} {a}"
    else:
        dmin, dmax = r_e["lundi"].min().date(), (r_e["lundi"].max() + pd.Timedelta(days=6)).date()
        sel_d = st.date_input("Du … au …", (dmin, dmax), format="DD/MM/YYYY")
        x1, x2 = sel_d if isinstance(sel_d, tuple) and len(sel_d) == 2 else (dmin, dmax)
        d1 = x1 - dt.timedelta(days=x1.weekday()); d2 = x2 + dt.timedelta(days=6 - x2.weekday())
        lib = f"S{d1.isocalendar()[1]} {d1.isocalendar()[0]} → S{d2.isocalendar()[1]} {d2.isocalendar()[0]}"
    st.caption(f"{lib} : du lundi {d1:%d/%m/%Y} au dimanche {d2:%d/%m/%Y}")
    st.divider()
    um = st.multiselect("Unité médicale", sorted(r_e["um"].unique()))
    cms = st.multiselect("Catégorie majeure (CM)", sorted(set(r_e["cm"]) | set(SEJ["cm_sej"] if not SEJ.empty else [])), format_func=R.lib_cm)
    gn_pool = set(r_e["gn"]) | set(SEJ["gn_sej"] if not SEJ.empty else [])
    gns = st.multiselect("Groupe nosologique (GN)", sorted(g for g in gn_pool if not cms or g[:2] in cms), format_func=R.lib_gn)
    r_m = r_e[r_e["mode_hospit"].isin(modes)]
    nsej = st.multiselect("N° de séjour SMR", sorted(r_m["num_sejour"].unique()), placeholder="Tous (saisir pour rechercher)")
    nnda = st.multiselect("NDA (n° administratif de séjour)", sorted(r_m["nas"].unique()), placeholder="Tous (saisir pour rechercher)")
    st.caption("HC : CM/GN du GME **séjour** · HDJ : CM/GN du GME **de la semaine**")
    st.divider()
    st.markdown("**Actes par journée (moyenne du séjour sur la période)**")
    _p = r_m[(r_m["lundi"] >= pd.Timestamp(d1)) & (r_m["lundi"] <= pd.Timestamp(d2))]
    _jp = _p.groupby(["finess", "num_sejour"])["nb_jours"].sum()
    _jp = _jp[_jp > 0]
    _rid2s = _p.set_index("rid")[["finess", "num_sejour"]]

    def _ratio(actes):
        if actes.empty or _jp.empty:
            return pd.Series(0.0, index=_jp.index)
        a = actes.loc[actes["rid"].isin(_rid2s.index), ["rid", "nb_realisations"]].join(_rid2s, on="rid")
        n = a.groupby(["finess", "num_sejour"])["nb_realisations"].sum()
        return (n.reindex(_jp.index).fillna(0) / _jp).round(2)

    def _slider(lbl, ratio, key):
        mx = float(max(1.0, -(-ratio.max() // 0.5) * 0.5)) if len(ratio) else 1.0
        v = st.slider(lbl, 0.0, mx, (0.0, mx), 0.5, key=key,
                      help="Réalisations d'actes de la période ÷ journées de présence (HC) ou venues (HDJ) de la période, par séjour.")
        return None if v == (0.0, mx) else set(ratio[(ratio >= v[0]) & (ratio <= v[1])].index)

    _A = D["actes"]
    keep_csarr = _slider("Nb d'actes CSARR/CSAR par journée", _ratio(_A[_A["catalogue"].isin(["CSARR", "CSAR"])] if not _A.empty else _A), "f_csarr_j")
    keep_ccam = _slider("Nb d'actes CCAM par journée", _ratio(D["ccam"]), "f_ccam_j")

# =============================================================== SÉLECTION
T1, T2 = pd.Timestamp(d1), pd.Timestamp(d2)
base = r_m
if um: base = base[base["um"].isin(um)]
if nsej: base = base[base["num_sejour"].isin(nsej)]
if nnda: base = base[base["nas"].isin(nnda)]
for _k in (keep_csarr, keep_ccam):
    if _k is not None:
        base = base[pd.MultiIndex.from_frame(base[["finess", "num_sejour"]]).isin(list(_k))]
per = base[(base["lundi"] >= T1) & (base["lundi"] <= T2)]
per_hc = per[per["mode_hospit"] == "HC"]
sej = SEJ.iloc[0:0] if SEJ.empty else SEJ[SEJ["finess"].isin(etab)]
if not per_hc.empty and not sej.empty:
    sej = sej.merge(per_hc[["finess", "num_sejour"]].drop_duplicates(), on=["finess", "num_sejour"])
    if cms: sej = sej[sej["cm_sej"].isin(cms)]
    if gns: sej = sej[sej["gn_sej"].isin(gns)]
    per_hc = per_hc.merge(sej[["finess", "num_sejour"]], on=["finess", "num_sejour"])
else:
    sej, per_hc = sej.iloc[0:0], per_hc.iloc[0:0]
per_hdj = per[per["mode_hospit"] == "HDJ"]
if cms: per_hdj = per_hdj[per_hdj["cm"].isin(cms)]
if gns: per_hdj = per_hdj[per_hdj["gn"].isin(gns)]
sel = pd.concat([per_hc, per_hdj])
rids = set(sel["rid"])
ok_hdj = per_hdj[~per_hdj["erreur_groupage"]]


def _pmsi_cols(lundis):
    """Année / mois PMSI d'un lundi de semaine (semaines complètes)."""
    an, mo = [], []
    for l in lundis:
        if pd.isna(l):
            an.append(0); mo.append(0); continue
        d = l.date(); a = d.year
        if d > bornes_annee_pmsi(a)[1]: a += 1
        elif d < bornes_annee_pmsi(a)[0]: a -= 1
        m = next((k for k in range(1, 13) if bornes_mois_pmsi(a, k)[0] <= d <= bornes_mois_pmsi(a, k)[1]), 12)
        an.append(a); mo.append(m)
    return {"annee_pmsi": an, "mois_pmsi": mo}


def _avec_periode(df, col_date, gran):
    """Période PMSI (mois ou semaine) d'une date quelconque (entrée, sortie)."""
    lundi = df[col_date] - pd.to_timedelta(df[col_date].dt.weekday, unit="D")
    t = pd.DataFrame({"lundi": lundi, **_pmsi_cols(lundi)}, index=df.index)
    return bucket(t, gran)


def bucket(df, gran):
    if gran == "Semaine":
        return df["lundi"].dt.strftime("%G-S%V")
    return df["annee_pmsi"].astype(int).astype(str) + "-M" + df["mois_pmsi"].astype(int).astype(str).str.zfill(2)


def bar_rep(df, titre, h=290):
    fig = px.bar(df, x="modalité", y="%", text=df["%"].map(lambda v: f"{v:.1f} %"), color="modalité",
                 color_discrete_map=COUL, hover_data={"n": True}, title=titre)
    return fig.update_layout(showlegend=False, height=h, margin=dict(t=40, b=10, l=10, r=10), xaxis_title=None)


def courbe(df, x, y, titre, color=None, ordre=None, h=320, suffixe=""):
    fig = px.line(df, x=x, y=y, color=color, markers=True, title=titre, color_discrete_map=COUL,
                  category_orders={color: ordre} if color and ordre else None)
    fig.update_layout(height=h, xaxis_title=None, legend_title=None, margin=dict(t=40, b=10, l=10, r=10))
    if suffixe:
        fig.update_yaxes(ticksuffix=suffixe)
    return fig


def pivot(df, index, col, val):
    """Tableau de valeurs à côté des courbes : périodes en colonnes."""
    p = df.pivot_table(index=col, columns=index, values=val, aggfunc="sum") if col else df.set_index(index)[[val]].T
    return p


def entete(titre):
    st.title(titre)
    st.caption(f"{', '.join(ETAB.get(e, e) for e in etab)} · {mode} · {lib} ({d1:%d/%m/%Y} → {d2:%d/%m/%Y})"
               + (f" · CM {', '.join(cms)}" if cms else "") + (f" · GN {', '.join(gns)}" if gns else ""))


def filtre_nb_actes(actes, cle, cat, key):
    """Filtre des séjours selon leur nombre d'actes (réalisations) sur la période."""
    n = actes.groupby(cle)["nb_realisations"].sum()
    if n.empty:
        return actes
    mx = int(n.max())
    lo, hi = st.slider(f"Nombre d'actes {cat} par séjour (période)", 0, max(mx, 1), (0, max(mx, 1)), key=key)
    garde = n[(n >= lo) & (n <= hi)].index
    return actes.set_index(cle).loc[lambda x: x.index.isin(garde)].reset_index()


# =============================================================== TABLEAU DE BORD
with T_TDB:
    entete(APP)
    h = D["hist"]; h = h[(h["finess"].isin(etab)) & (h["fichier"] != "EFFACEMENT")] if not h.empty else h
    dj = derniere_journee(RHS[RHS["finess"].isin(etab)])
    i1, i2 = st.columns(2)
    i1.info(f"🔄 Dernière actualisation : **{pd.Timestamp(h['horodatage'].max()):%d/%m/%Y à %H:%M}**" if not h.empty else "🔄 Dernière actualisation : –")
    i2.info(f"📅 Dernière journée prise en compte : **{dj:%A %d/%m/%Y}**".replace("Monday", "lundi").replace("Tuesday", "mardi")
            .replace("Wednesday", "mercredi").replace("Thursday", "jeudi").replace("Friday", "vendredi")
            .replace("Saturday", "samedi").replace("Sunday", "dimanche") if dj is not None else "📅 –")
    if sel.empty:
        st.warning("Aucun RHS pour ces filtres.")
    if "HC" in modes and not per_hc.empty:
        st.subheader("Hospitalisation complète")
        sorties = sej[sej["date_fin_sejour"].between(T1, T2)]
        entrees = sej[sej["date_debut_sejour"].between(T1, T2)]
        c = st.columns(6)
        c[0].metric("Séjours présents", fmt(len(sej)))
        c[1].metric("Journées de présence", fmt(per_hc["nb_jours"].sum()), help="JP = présence à minuit (nuitées)")
        c[2].metric("Entrées", fmt(len(entrees)))
        c[3].metric("Sorties", fmt(len(sorties)))
        c[4].metric("DMS des sortis (JP)", f"{sorties['jp_sejour'].mean():.1f}" if len(sorties) else "–")
        het = int(sej["gme_heterogene"].sum())
        c[5].metric("Séjours à GME hétérogènes", f"{fmt(het)} ({100*het/len(sej):.1f} %)" if len(sej) else "–")
        col = st.columns(3)
        col[0].plotly_chart(bar_rep(repartition(sej["intensite_sej"], INTENSITE_HC), "Intensité de réadaptation (séjours)"), width="stretch", key="hc_i")
        col[1].plotly_chart(bar_rep(repartition(sej["lourdeur_sej"], LOURDEUR), "Lourdeur (séjours)"), width="stretch", key="hc_l")
        col[2].plotly_chart(bar_rep(repartition(sej["severite_sej"], SEVERITE_HC), "Sévérité (séjours)"), width="stretch", key="hc_s")
        st.caption("GME séjour : GN majoritaire sur les 10 premiers RHS (égalité → 1er rencontré) ; intensité la plus fréquente "
                   "sur le séjour (égalité → la plus élevée) ; lourdeur et sévérité les plus élevées.")
        if het:
            with st.expander(f"🔎 {het} séjour(s) HC à GME hétérogènes : nombre de RHS et semaines par GME"):
                dh = detail_heterogenes(RHS, sej).sort_values("NDA", ascending=False, kind="stable")
                dh.insert(5, "Libellé GME du RHS", dh["GME du RHS"].map(R.lib_gme))
                st.dataframe(dh, hide_index=True, width="stretch", height=H15)
    if "HDJ" in modes and not per_hdj.empty:
        st.divider()
        st.subheader("Hospitalisation de jour")
        c = st.columns(4)
        c[0].metric("Séjours (patients) présents", fmt(per_hdj[["finess", "num_sejour"]].drop_duplicates().shape[0]))
        c[1].metric("Venues", fmt(per_hdj["nb_jours"].sum()))
        c[2].metric("RHS (semaines valorisées)", fmt(len(per_hdj)))
        c[3].metric("Venues / semaine", f"{per_hdj['nb_jours'].sum()/len(per_hdj):.2f}")
        col = st.columns([2, 1])
        col[0].plotly_chart(bar_rep(repartition(ok_hdj["intensite"], INTENSITE_HDJ), "Intensité de réadaptation (RHS hebdomadaires)"), width="stretch", key="hdj_i")
        with col[1]:
            st.markdown("**Rappels HDJ**")
            st.markdown("- GME valorisé **par semaine** (RHS)\n- Lourdeur : toujours **A**\n- Sévérité : toujours **0**\n- **H** = pédiatrie\n- Ouvert du **lundi au vendredi**")
            we = per_hdj["presence"].str[5:7].str.contains("1").sum()
            st.metric("RHS avec venue le week-end", fmt(we), delta="à vérifier" if we else None, delta_color="inverse")
        jv = jours_presence(per_hdj)
        if not jv.empty:
            rj = jv["jour_semaine"].value_counts().reindex(JOURS, fill_value=0).rename_axis("jour").reset_index(name="venues")
            rj["%"] = (100 * rj["venues"] / rj["venues"].sum()).round(1)
            g1, g2 = st.columns([3, 2])
            fig = px.bar(rj, x="jour", y="venues", text=rj["%"].map(lambda v: f"{v:.1f} %"), title="Répartition des venues HDJ selon le jour de la semaine",
                         color=rj["jour"].isin(["samedi", "dimanche"]).map({True: "week-end (anormal)", False: "lundi → vendredi"}),
                         color_discrete_map={"week-end (anormal)": "#c00000", "lundi → vendredi": COUL["HDJ"]})
            g1.plotly_chart(fig.update_layout(height=300, legend_title=None, xaxis_title=None), width="stretch", key="hdj_jours")
            g2.dataframe(rj.set_index("jour"), width="stretch")
    st.download_button("⬇️ Exporter les RHS sélectionnés (CSV)", sel.rename(columns={"nas": "nda"}).to_csv(index=False, sep=";").encode("utf-8-sig"), "rhs_selection.csv")

# =============================================================== ÉVOLUTION (courbes, tableaux sous les graphiques)
def table_sous(df):
    st.dataframe(df, width="stretch")


with T_EVO:
    entete("Évolution chronologique")
    gran = st.segmented_control("Granularité", ["Mois", "Semaine"], default="Mois") or "Mois"
    with st.expander("ℹ️ Définitions"):
        st.markdown(
            "- **Séjours présents** : séjours ayant **au moins un RHS** (une semaine de présence) dans la période, "
            "qu'ils soient **en cours ou terminés**. Un même séjour est compté dans chaque période où il est présent.\n"
            "- **Entrées** / **Sorties** : séjours dont la date de début / de fin tombe dans la période.\n"
            "- **HDJ** : un séjour HDJ produit **un RHS par semaine** ; à la granularité *semaine*, séjours présents = RHS "
            "(c'est normal). L'indicateur utile est alors le nombre de **venues** et de **venues par séjour**. "
            "Au mois, un séjour présent plusieurs semaines n'est compté qu'une fois.")
    if not per_hc.empty:
        st.subheader("HC")
        x = per_hc.assign(periode=bucket(per_hc, gran))
        act = x.groupby("periode").agg(JP=("nb_jours", "sum"), **{"Séjours présents": ("num_sejour", "nunique")}).reset_index()
        sj = sej.assign(p_deb=_avec_periode(sej, "date_debut_sejour", gran), p_fin=_avec_periode(sej, "date_fin_sejour", gran))
        act = act.merge(sj.groupby("p_deb").size().rename("Entrées"), left_on="periode", right_index=True, how="left") \
                 .merge(sj.dropna(subset=["date_fin_sejour"]).groupby("p_fin").size().rename("Sorties"), left_on="periode", right_index=True, how="left").fillna(0)
        act[["Entrées", "Sorties"]] = act[["Entrées", "Sorties"]].astype(int)
        st.plotly_chart(courbe(act, "periode", "JP", "Journées de présence").update_traces(line_color=COUL["HC"]), width="stretch")
        st.plotly_chart(courbe(act.melt(id_vars="periode", value_vars=["Séjours présents", "Entrées", "Sorties"]), "periode", "value",
                               "Séjours présents, entrées et sorties", "variable"), width="stretch")
        table_sous(act.set_index("periode").T)
        xs = x[["periode", "finess", "num_sejour"]].drop_duplicates().merge(sej, on=["finess", "num_sejour"])
        for cc, t, ordre in [("intensite_sej", "Intensité", INTENSITE_HC), ("lourdeur_sej", "Lourdeur", LOURDEUR), ("severite_sej", "Sévérité", SEVERITE_HC)]:
            p = xs.groupby(["periode", cc]).size().reset_index(name="n")
            p["%"] = (100 * p["n"] / p.groupby("periode")["n"].transform("sum")).round(1)
            st.plotly_chart(courbe(p, "periode", "%", f"{t} (% des séjours présents)", cc, ordre, suffixe=" %"), width="stretch", key=f"evo_{cc}")
            ordre_l = [o for o in ordre if o in p[cc].values]
            st.markdown(f"**{t} – % des séjours présents**")
            table_sous(p.pivot_table(index=cc, columns="periode", values="%").reindex(ordre_l))
            st.markdown(f"**{t} – nombre de séjours présents**")
            table_sous(p.pivot_table(index=cc, columns="periode", values="n", aggfunc="sum").reindex(ordre_l).fillna(0).astype(int))
    if not per_hdj.empty:
        st.subheader("HDJ")
        x = per_hdj.assign(periode=bucket(per_hdj, gran))
        act = x.groupby("periode").agg(Venues=("nb_jours", "sum"), **{"Séjours présents": ("num_sejour", "nunique")}, RHS=("rid", "count")).reset_index()
        act["Venues / séjour"] = (act["Venues"] / act["Séjours présents"]).round(2)
        cols_v = ["Venues", "Séjours présents"] + (["RHS"] if gran == "Mois" else [])
        if gran == "Semaine":
            act = act.drop(columns="RHS")
        st.plotly_chart(courbe(act.melt(id_vars="periode", value_vars=cols_v), "periode", "value", "Activité HDJ", "variable"), width="stretch")
        st.plotly_chart(courbe(act, "periode", "Venues / séjour", "Venues par séjour présent"), width="stretch")
        table_sous(act.set_index("periode").T)
        p = x[~x["erreur_groupage"]].groupby(["periode", "intensite"]).size().reset_index(name="n")
        p["%"] = (100 * p["n"] / p.groupby("periode")["n"].transform("sum")).round(1)
        st.plotly_chart(courbe(p, "periode", "%", "Intensité (% des RHS)", "intensite", INTENSITE_HDJ, suffixe=" %"), width="stretch", key="evo_hdj_i")
        ordre_l = [o for o in INTENSITE_HDJ if o in p["intensite"].values]
        st.markdown("**Intensité – % des RHS**")
        table_sous(p.pivot_table(index="intensite", columns="periode", values="%").reindex(ordre_l))
        st.markdown("**Intensité – nombre de RHS**")
        table_sous(p.pivot_table(index="intensite", columns="periode", values="n", aggfunc="sum").reindex(ordre_l).fillna(0).astype(int))

# =============================================================== DURÉE DE SÉJOUR
JFR = {0: "lundi", 1: "mardi", 2: "mercredi", 3: "jeudi", 4: "vendredi", 5: "samedi", 6: "dimanche"}
CLASSES_DS = [(-1, 7, "0–7 j"), (7, 14, "8–14 j"), (14, 21, "15–21 j"), (21, 28, "22–28 j"), (28, 42, "29–42 j"),
              (42, 60, "43–60 j"), (60, 90, "61–90 j"), (90, 10**6, "> 90 j")]


def _classe(d):
    return next(l for lo, hi, l in CLASSES_DS if lo < d <= hi)


def _stats(x):
    x = x.dropna()
    return {"Séjours": len(x), "Moyenne": round(x.mean(), 1) if len(x) else None, "Médiane": x.median() if len(x) else None,
            "P25": x.quantile(.25) if len(x) else None, "P75": x.quantile(.75) if len(x) else None,
            "Min": x.min() if len(x) else None, "Max": x.max() if len(x) else None}


def _jours_es(df, titre, key):
    """Entrées et sorties selon le jour de la semaine (séjours dont la date tombe dans la période)."""
    e = df[df["date_debut_sejour"].between(T1, T2 + pd.Timedelta(days=0))]["date_debut_sejour"].dt.weekday.map(JFR).value_counts()
    s_ = df[df["date_fin_sejour"].between(T1, T2)]["date_fin_sejour"].dt.weekday.map(JFR).value_counts()
    t = pd.DataFrame({"Entrées": e, "Sorties": s_}).reindex(JOURS).fillna(0).astype(int)
    t["% entrées"] = (100 * t["Entrées"] / max(t["Entrées"].sum(), 1)).round(1)
    t["% sorties"] = (100 * t["Sorties"] / max(t["Sorties"].sum(), 1)).round(1)
    lg = t[["Entrées", "Sorties"]].rename_axis("jour").reset_index().melt(id_vars="jour", var_name="mouvement", value_name="séjours")
    st.plotly_chart(px.bar(lg, x="jour", y="séjours", color="mouvement", barmode="group", title=titre,
                           color_discrete_map={"Entrées": "#2e75b6", "Sorties": "#ed7d31"}).update_layout(height=320, xaxis_title=None, legend_title=None),
                    width="stretch", key=key)
    st.dataframe(t.rename_axis("jour").T, width="stretch")


with T_DMS:
    entete("Durée de séjour")
    st.caption("Analyse des séjours **sortis** dans la période (date de fin de séjour comprise dans la période). "
               "HC : durée = nuitées (date de sortie − date d'entrée), conforme à la JP « présence à minuit ». "
               "HDJ : durée calendaire (sortie − entrée + 1 jour) et nombre de venues du séjour (venues des RHS chargés : sous-estimé pour un séjour commencé avant les données déposées).")
    gd = st.segmented_control("Granularité de l'évolution", ["Mois", "Semaine"], default="Mois", key="g_dms") or "Mois"
    if "HC" in modes and not sej.empty:
        st.subheader("Hospitalisation complète")
        so = sej[sej["date_fin_sejour"].between(T1, T2)].copy()
        so["durée (nuitées)"] = (so["date_fin_sejour"] - so["date_debut_sejour"]).dt.days
        en_cours = sej[sej["date_fin_sejour"].isna() | (sej["date_fin_sejour"] > T2)]
        stt = _stats(so["durée (nuitées)"])
        k = st.columns(6)
        k[0].metric("Séjours sortis", fmt(stt["Séjours"]))
        k[1].metric("DMS (nuitées)", f"{stt['Moyenne']:.1f}" if stt["Séjours"] else "–")
        k[2].metric("Durée médiane", f"{stt['Médiane']:.0f}" if stt["Séjours"] else "–")
        k[3].metric("P25 – P75", f"{stt['P25']:.0f} – {stt['P75']:.0f}" if stt["Séjours"] else "–")
        k[4].metric("Durée max", fmt(stt["Max"]) if stt["Séjours"] else "–")
        k[5].metric("Séjours en cours en fin de période", fmt(len(en_cours)))
        if len(so):
            so["classe"] = so["durée (nuitées)"].map(_classe)
            cl = so["classe"].value_counts().reindex([c[2] for c in CLASSES_DS], fill_value=0).rename_axis("classe").reset_index(name="séjours")
            cl["%"] = (100 * cl["séjours"] / cl["séjours"].sum()).round(1)
            st.plotly_chart(px.bar(cl, x="classe", y="séjours", text=cl["%"].map(lambda v: f"{v:.1f} %"), title="Répartition des séjours sortis par durée")
                            .update_traces(marker_color=COUL["HC"]).update_layout(height=320, xaxis_title=None), width="stretch", key="dms_cl")
            st.dataframe(cl.set_index("classe").T, width="stretch")
            ev = so.assign(periode=_avec_periode(so, "date_fin_sejour", gd)).groupby("periode")["durée (nuitées)"] \
                   .agg(Sorties="count", DMS="mean", Médiane="median").round(1).reset_index()
            st.plotly_chart(courbe(ev.melt(id_vars="periode", value_vars=["DMS", "Médiane"]), "periode", "value",
                                   "Évolution de la DMS et de la durée médiane (séjours sortis)", "variable"), width="stretch", key="dms_evo")
            st.dataframe(ev.set_index("periode").T, width="stretch")
            st.markdown("**DMS et médiane par catégorie majeure et par GN (GME séjour)**")
            c1, c2 = st.columns(2)
            t_cm = so.groupby("cm_sej")["durée (nuitées)"].agg(Séjours="count", DMS="mean", Médiane="median").round(1).reset_index()
            t_cm.insert(1, "Libellé CM", t_cm["cm_sej"].map(R.CM_LIB))
            c1.dataframe(t_cm.rename(columns={"cm_sej": "CM"}).sort_values("Séjours", ascending=False), hide_index=True, width="stretch", height=H15)
            t_gn = so.groupby("gn_sej")["durée (nuitées)"].agg(Séjours="count", DMS="mean", Médiane="median").round(1).reset_index()
            t_gn.insert(1, "Libellé GN", t_gn["gn_sej"].map(R.GN_LIB))
            c2.dataframe(t_gn.rename(columns={"gn_sej": "GN"}).sort_values("Séjours", ascending=False), hide_index=True, width="stretch", height=H15)
            with st.expander("Détail des séjours HC sortis"):
                st.dataframe(so[["finess", "num_sejour", "nas", "date_debut_sejour", "date_fin_sejour", "durée (nuitées)", "jp_sejour", "gme_sej", "classe"]]
                             .rename(columns={"nas": "NDA", "jp_sejour": "JP comptées dans les RHS"}).sort_values("durée (nuitées)", ascending=False),
                             hide_index=True, width="stretch", height=H15)
        _jours_es(sej, "HC – entrées et sorties selon le jour de la semaine", "dms_es_hc")
    if "HDJ" in modes and not per_hdj.empty:
        st.subheader("Hospitalisation de jour")
        hs = RHS[(RHS["mode_hospit"] == "HDJ") & RHS["finess"].isin(etab)].merge(per_hdj[["finess", "num_sejour"]].drop_duplicates(), on=["finess", "num_sejour"])
        sh = hs.groupby(["finess", "num_sejour", "nas"]).agg(date_debut_sejour=("date_debut_sejour", "min"), date_fin_sejour=("date_fin_sejour", "max"),
                                                              venues=("nb_jours", "sum"), semaines=("rid", "count")).reset_index()
        so = sh[sh["date_fin_sejour"].between(T1, T2)].copy()
        so["durée calendaire (j)"] = (so["date_fin_sejour"] - so["date_debut_sejour"]).dt.days + 1
        k = st.columns(5)
        k[0].metric("Séjours HDJ sortis", fmt(len(so)))
        k[1].metric("Durée calendaire moyenne (j)", f"{so['durée calendaire (j)'].mean():.1f}" if len(so) else "–")
        k[2].metric("Durée calendaire médiane (j)", f"{so['durée calendaire (j)'].median():.0f}" if len(so) else "–")
        k[3].metric("Venues moyennes / séjour", f"{so['venues'].mean():.1f}" if len(so) else "–")
        k[4].metric("Venues médianes / séjour", f"{so['venues'].median():.0f}" if len(so) else "–")
        if len(so):
            ev = so.assign(periode=_avec_periode(so, "date_fin_sejour", gd)).groupby("periode").agg(
                Sorties=("num_sejour", "count"), **{"Durée moyenne (j)": ("durée calendaire (j)", "mean"), "Durée médiane (j)": ("durée calendaire (j)", "median"),
                                                    "Venues moyennes": ("venues", "mean"), "Venues médianes": ("venues", "median")}).round(1).reset_index()
            st.plotly_chart(courbe(ev.melt(id_vars="periode", value_vars=["Venues moyennes", "Venues médianes"]), "periode", "value",
                                   "Évolution du nombre de venues par séjour sorti", "variable"), width="stretch", key="dms_hdj_evo")
            st.dataframe(ev.set_index("periode").T, width="stretch")
            with st.expander("Détail des séjours HDJ sortis"):
                st.dataframe(so.rename(columns={"nas": "NDA"}).sort_values("venues", ascending=False), hide_index=True, width="stretch", height=H15)
        _jours_es(sh, "HDJ – entrées et sorties selon le jour de la semaine", "dms_es_hdj")
    st.caption("Les durées portent sur les dates de début et de fin du séjour présentes dans le RHS : un séjour commencé avant les données "
               "chargées est bien mesuré depuis sa date d'entrée réelle.")

# =============================================================== CM & GN
with T_CMGN:
    entete("Catégories majeures et groupes nosologiques")
    unite = st.segmented_control("Affichage", ["Séjours", "Journées"], default="Séjours", key="unite_cm") or "Séjours"
    if not sej.empty:
        st.subheader("HC (GME séjour)")
        jp = per_hc.groupby(["finess", "num_sejour"])["nb_jours"].sum().rename("jp_periode").reset_index()
        s2 = sej.merge(jp, on=["finess", "num_sejour"])
        cm = s2.groupby("cm_sej").agg(Séjours=("num_sejour", "count"), Journées=("jp_periode", "sum")).reset_index()
        cm.insert(1, "Libellé CM", cm["cm_sej"].map(R.CM_LIB)); cm = cm.rename(columns={"cm_sej": "CM"})
        cm["% séjours"] = (100 * cm["Séjours"] / cm["Séjours"].sum()).round(1); cm["% journées"] = (100 * cm["Journées"] / cm["Journées"].sum()).round(1)
        cm["Étiquette"] = cm["CM"] + " – " + cm["Libellé CM"].fillna("")
        st.plotly_chart(px.pie(cm, names="Étiquette", values=unite, title=f"{unite} HC par CM", hole=.35)
                        .update_traces(textinfo="percent+value").update_layout(height=560, legend=dict(orientation="v")), width="stretch")
        st.dataframe(cm.drop(columns="Étiquette").sort_values(unite, ascending=False), hide_index=True, width="stretch")
        gn = s2.groupby(["cm_sej", "gn_sej"]).agg(Séjours=("num_sejour", "count"), Journées=("jp_periode", "sum"),
                                                     **{f"% {k}": ("intensite_sej", lambda s, k=k: round(100 * (s == k).mean(), 1)) for k in INTENSITE_HC},
                                                     **{"% C": ("lourdeur_sej", lambda s: round(100 * (s == "C").mean(), 1)),
                                                        "% sév. 2": ("severite_sej", lambda s: round(100 * (s == "2").mean(), 1))}).reset_index()
        gn.insert(2, "Libellé GN", gn["gn_sej"].map(R.GN_LIB))
        gn = gn.rename(columns={"cm_sej": "CM", "gn_sej": "GN"}).sort_values(unite, ascending=False)
        st.plotly_chart(px.bar(gn.head(20), x="GN", y=unite, color="CM", hover_data=["Libellé GN"], title=f"Top 20 GN ({unite.lower()})").update_layout(height=340), width="stretch")
        st.dataframe(gn, hide_index=True, width="stretch", height=H15)
    if not per_hdj.empty:
        st.subheader("HDJ (GME hebdomadaire)")
        u = "venues" if unite == "Journées" else "séjours"
        cm = per_hdj.groupby("cm").agg(RHS=("rid", "count"), venues=("nb_jours", "sum"), séjours=("num_sejour", "nunique")).reset_index()
        cm.insert(1, "Libellé CM", cm["cm"].map(R.CM_LIB)); cm = cm.rename(columns={"cm": "CM"})
        cm["Étiquette"] = cm["CM"] + " – " + cm["Libellé CM"].fillna("")
        st.plotly_chart(px.pie(cm, names="Étiquette", values=u, title=f"{u.capitalize()} HDJ par CM", hole=.35)
                        .update_traces(textinfo="percent+value").update_layout(height=560), width="stretch")
        st.dataframe(cm.drop(columns="Étiquette").sort_values(u, ascending=False), hide_index=True, width="stretch")
        gn = ok_hdj.groupby(["cm", "gn"]).agg(RHS=("rid", "count"), venues=("nb_jours", "sum"), séjours=("num_sejour", "nunique"),
                                              **{f"% {k}": ("intensite", lambda s, k=k: round(100 * (s == k).mean(), 1)) for k in INTENSITE_HDJ}).reset_index()
        gn.insert(2, "Libellé GN", gn["gn"].map(R.GN_LIB))
        gn = gn.rename(columns={"cm": "CM", "gn": "GN"}).sort_values(u, ascending=False)
        st.plotly_chart(px.bar(gn.head(20), x="GN", y=u, color="CM", hover_data=["Libellé GN"], title=f"Top 20 GN ({u})").update_layout(height=340), width="stretch")
        st.dataframe(gn, hide_index=True, width="stretch", height=H15)
    with st.expander("📘 Seuils des niveaux de réadaptation par GN (Manuel des GME 2026, vol. 2)"):
        st.markdown(
            "**Lecture du tableau.** Les colonnes **HC P / S / T / U** et **HTP H / I / J / K / L** indiquent, pour chaque GN, "
            "les niveaux d'intensité de réadaptation **qui existent dans la classification** : ✅ = le GN est subdivisé selon ce niveau "
            "(un GME avec cette 5e position est possible), vide = niveau inexistant pour ce GN. Exemple : un GN coché uniquement en **S** "
            "n'est pas subdivisé, tous ses séjours HC sont classés en réadaptation spécialisée importante.\n\n"
            "Les **seuils** (séjour et jour, spécialisés et globaux) sont les scores RR à atteindre (HC : S si seuils spécialisés atteints, "
            "sinon T si seuils globaux atteints, sinon U ; HTP : I ≥ seuil haut, J ≥ seuil bas, sinon K). P et H = pédiatrie (< 18 ans).")
        sv = R.seuils()
        gn_vus = set(sej["gn_sej"] if not sej.empty else []) | set(per_hdj["gn"])
        if st.checkbox("Afficher uniquement les GN présents dans la sélection (décocher pour voir tous les GN du manuel)", value=True):
            sv = sv[sv["GN"].isin(gn_vus)]
        for c_ in ["HC P", "HC S", "HC T", "HC U", "HTP H", "HTP I", "HTP J", "HTP K", "HTP L"]:
            sv[c_] = sv[c_].map(lambda b: "✅" if b else "")
        st.dataframe(sv.drop(columns="Commentaire HC"), hide_index=True, width="stretch", height=H15)
        st.markdown("**Commentaires HC (texte intégral)**")
        com = sv[sv["Commentaire HC"].fillna("").str.strip() != ""][["GN", "Libellé", "Commentaire HC"]]
        st.table(com.set_index("GN"))

# =============================================================== CSARR / CSAR
def avec_rhs(df):
    df = df.merge(sel[["rid", "finess", "num_sejour", "nas", "mode_hospit", "semaine", "um", "gn"]], on="rid", suffixes=("", "_r"))
    return df.loc[:, ~df.columns.str.endswith("_r")]


with T_CSARR:
    entete("Actes de réadaptation CSARR / CSAR")
    ACT = D["actes"]
    act = avec_rhs(ACT[ACT["rid"].isin(rids) & ACT["catalogue"].isin(["CSARR", "CSAR"])])
    if act.empty:
        st.info("Aucun acte CSARR / CSAR pour cette sélection.")
    else:
        act["lib_intervenant"] = act["intervenant"].map(INTERV).fillna("")
        f1, f2, f3 = st.columns(3)
        cats = f1.multiselect("Catalogue", ["CSARR", "CSAR"], default=["CSARR", "CSAR"])
        ivs = f2.multiselect("Intervenant", sorted(act["intervenant"].unique()), format_func=lambda c: f"{c} – {INTERV.get(c, '?')}")
        with f3:
            act = act[act["catalogue"].isin(cats)]
            if ivs: act = act[act["intervenant"].isin(ivs)]
            act = filtre_nb_actes(act, ["finess", "num_sejour"], "CSARR/CSAR", "nb_csarr")
        sej_act = act[["finess", "num_sejour"]].drop_duplicates()
        sel_a = sel.merge(sej_act, on=["finess", "num_sejour"]) if (ivs or len(sej_act) < sel[["finess", "num_sejour"]].drop_duplicates().shape[0]) else sel
        nb_jp = sel_a["nb_jours"].sum()
        c = st.columns(6)
        c[0].metric("Actes (lignes)", fmt(len(act)))
        c[1].metric("Réalisations", fmt(act["nb_realisations"].sum()))
        c[2].metric("Séjours concernés", fmt(len(sej_act)))
        c[3].metric("Réalisations / journée", f"{act['nb_realisations'].sum()/nb_jp:.2f}" if nb_jp else "–")
        c[4].metric("Avec modulateur de technicité (PTS)", fmt((act["mod_technicite"] != "").sum()))
        c[5].metric("Score RR global / JP (période)", f"{act['score_rr'].sum()/nb_jp:.0f}" if nb_jp else "–")

        sub = st.tabs(["Synthèse", "Qualité : actes par jour", "Scores RR & niveaux de réadaptation", "Détail des actes"])
        with sub[0]:
            g1, g2 = st.columns(2)
            it = act.groupby(["intervenant", "lib_intervenant"]).agg(actes=("code", "count"), réalisations=("nb_realisations", "sum"), **{"somme des pondérations": ("score_rr", "sum")}).reset_index().sort_values("réalisations", ascending=False)
            g1.plotly_chart(px.bar(it, x="intervenant", y="réalisations", hover_data=["lib_intervenant"], title="Réalisations par intervenant").update_layout(height=300), width="stretch")
            top = act.groupby(["code_csarr", "libelle", "type_acte"]).agg(actes=("code", "count"), réalisations=("nb_realisations", "sum"), **{"somme des pondérations": ("score_rr", "sum")}).reset_index().sort_values("réalisations", ascending=False)
            g2.plotly_chart(px.bar(top.head(20), x="code_csarr", y="réalisations", hover_data=["libelle"], title="Top 20 actes").update_layout(height=300), width="stretch")
            st.caption("**Somme des pondérations** = Σ (pondération de l'acte + majoration de lieu) × nombre de réalisations. "
                       "Ce n'est pas un score RR : le score RR rapporte cette somme au séjour ou à la journée (voir l'onglet *Scores RR*).")
            st.dataframe(it, hide_index=True, width="stretch")
            st.dataframe(top, hide_index=True, width="stretch", height=H15)
            m1, m2 = st.columns(2)
            m1.markdown("**Modulateurs de technicité (PTS)**"); m1.dataframe(act["mod_technicite"].replace("", "(aucun)").value_counts(), width="stretch")
            m2.markdown("**Modulateurs de lieu**"); m2.dataframe(act["mod_lieu"].replace("", "(aucun)").value_counts(), width="stretch")
            st.caption("Pondération : couple acte / intervenant si la pondération diffère selon la profession, sinon pondération « tous intervenants » "
                       f"(ACTES_ponderations) ; majoration de lieu HW/LJ/L3 (+30 / +5 collectif) et XH (+60). Codes absents du référentiel : {fmt((~act['pond_trouvee'].astype(bool)).sum())}.")

        with sub[1]:
            st.caption("Chaque journée de présence (HC) ou venue (HDJ) est croisée avec les actes datés de ce jour. "
                       "HC : pas de prise en charge systématique le week-end. HDJ : ouvert du lundi au vendredi.")
            jours = jours_presence(sel_a)
            apd = act.groupby(["rid", "date_realisation"])["nb_realisations"].sum().rename("actes").reset_index()
            apd["date_realisation"] = pd.to_datetime(apd["date_realisation"])
            jj = jours.merge(apd, left_on=["rid", "jour"], right_on=["rid", "date_realisation"], how="left").fillna({"actes": 0})
            jj = jj.merge(sel_a[["rid", "finess", "num_sejour", "nas", "mode_hospit", "semaine"]], on="rid")
            hors = apd.merge(jours, left_on=["rid", "date_realisation"], right_on=["rid", "jour"], how="left", indicator=True)
            n_hors = int(hors.loc[hors["_merge"] == "left_only", "actes"].sum())
            jj["type_jour"] = jj["jour_semaine"].isin(["samedi", "dimanche"]).map({True: "week-end", False: "semaine"})
            k = st.columns(5)
            sem_ = jj[jj["type_jour"] == "semaine"]
            k[0].metric("Journées analysées", fmt(len(jj)))
            k[1].metric("Jours de semaine sans acte", f"{fmt((sem_['actes'] == 0).sum())} ({100*(sem_['actes'] == 0).mean():.1f} %)" if len(sem_) else "–")
            k[2].metric("Actes / jour de semaine", f"{sem_['actes'].mean():.2f}" if len(sem_) else "–")
            k[3].metric("Réalisations hors journée de présence", fmt(n_hors), help="Ex. jour de sortie en HC (journée codée 0)")
            we_hdj = jj[(jj["mode_hospit"] == "HDJ") & (jj["type_jour"] == "week-end")]
            k[4].metric("⚠️ Venues HDJ le week-end", fmt(len(we_hdj)), delta="anormal" if len(we_hdj) else None, delta_color="inverse")
            jj["classe"] = jj["actes"].clip(upper=10).astype(int).astype(str).replace("10", "≥10")
            ordre_cl = [str(i) for i in range(10)] + ["≥10"]
            for mh in [m for m in modes if (jj["mode_hospit"] == m).any()]:
                x = jj[jj["mode_hospit"] == mh]
                st.markdown(f"**{mh} – journées selon le nombre d'actes et le jour de la semaine**")
                tb = x.pivot_table(index="jour_semaine", columns="classe", values="rid", aggfunc="count", fill_value=0)
                tb = tb.reindex(index=[j for j in JOURS if j in tb.index], columns=[c for c in ordre_cl if c in tb.columns])
                tb["Total"] = tb.sum(axis=1)
                tb["% sans acte"] = (100 * tb.get("0", 0) / tb["Total"]).round(1)
                tb["actes / jour"] = x.groupby("jour_semaine")["actes"].mean().reindex(tb.index).round(2)
                g1, g2 = st.columns([3, 2])
                p = x.groupby(["jour_semaine", "classe"]).size().reset_index(name="journées")
                g1.plotly_chart(px.bar(p, x="classe", y="journées", color="jour_semaine", barmode="group",
                                       category_orders={"classe": ordre_cl, "jour_semaine": JOURS}).update_layout(height=320, xaxis_title="actes / jour", legend_title=None), width="stretch", key=f"apj{mh}")
                g2.dataframe(tb, width="stretch")
            niv = st.radio("Niveau d'analyse", ["Séjour", "RHS (semaine)"], horizontal=True)
            inclure_we = st.checkbox("Inclure les samedis et dimanches dans le calcul", value=False)
            base_j = jj if inclure_we else jj[jj["type_jour"] == "semaine"]
            cle = ["finess", "num_sejour", "nas", "mode_hospit"] + (["semaine"] if niv != "Séjour" else [])
            t = base_j.groupby(cle).agg(journées=("jour", "count"), jours_0_acte=("actes", lambda s: int((s == 0).sum())),
                                        jours_1_acte=("actes", lambda s: int((s == 1).sum())), jours_2_actes=("actes", lambda s: int((s == 2).sum())),
                                        jours_3plus=("actes", lambda s: int((s >= 3).sum())), actes=("actes", "sum")).reset_index()
            we = jj[jj["type_jour"] == "week-end"].groupby(cle)["jour"].count().rename("jours_week-end")
            t = t.merge(we, on=cle, how="left").fillna({"jours_week-end": 0})
            t["actes / jour"] = (t["actes"] / t["journées"]).round(2)
            t["% jours sans acte"] = (100 * t["jours_0_acte"] / t["journées"]).round(1)
            seuil = st.slider("Afficher les lignes avec au moins x % de journées sans acte", 0, 100, 50)
            st.dataframe(t[t["% jours sans acte"] >= seuil].rename(columns={"nas": "NDA"}).sort_values("% jours sans acte", ascending=False),
                         hide_index=True, width="stretch", height=H15)
            if len(we_hdj):
                st.markdown("**⚠️ Venues HDJ pointées le samedi ou le dimanche**")
                st.dataframe(we_hdj[["finess", "num_sejour", "nas", "semaine", "jour", "jour_semaine", "actes"]].rename(columns={"nas": "NDA"}), hide_index=True, width="stretch")

        with sub[2]:
            st.caption("Manuel des GME 2026 vol. 1 §3.3-3.4. HC : score au séjour = tous les actes CSARR/CSAR (transcodés) et CCAM de réadaptation "
                       "du séjour (semaine, week-end, jour de sortie) ; score par jour = score séjour ÷ JP du lundi au vendredi. "
                       "Spécialisé = actes de la liste du GN (ACTES_listes_SPE). Calcul sur l'ensemble des RHS du séjour disponibles dans la base.")
            if not sej.empty:
                s3 = sej[["finess", "num_sejour", "nas", "gme_sej", "gn_sej", "age", "jp_sejour", "jp_lv_sejour", "rr_spe_sejour", "rr_spe_jour",
                          "rr_glob_sejour", "rr_glob_jour", "rr_spe_par_jp", "rr_glob_par_jp", "intensite_sej", "intensite_calculee", "concordance_intensite"]].copy()
                sv = R.seuils().set_index("GN")
                for c_, k_ in [("seuil séj spé", "Seuil séj spé"), ("seuil jour spé", "Seuil jour spé"), ("seuil séj glob", "Seuil séj glob"), ("seuil jour glob", "Seuil jour glob")]:
                    s3[c_] = s3["gn_sej"].map(sv[k_])
                k = st.columns(5)
                k[0].metric("RR spé moyen / séjour", fmt(s3["rr_spe_sejour"].mean()))
                k[1].metric("RR spé moyen / jour (L→V)", f"{s3['rr_spe_jour'].mean():.1f}")
                k[2].metric("RR global moyen / séjour", fmt(s3["rr_glob_sejour"].mean()))
                k[3].metric("RR global moyen / jour (L→V)", f"{s3['rr_glob_jour'].mean():.1f}")
                k[4].metric("Concordance intensité recalculée / GME", f"{100*s3['concordance_intensite'].mean():.1f} %")
                st.markdown("**HC – scores par séjour**")
                vue = st.radio("Afficher", ["Tous les séjours", "Discordances uniquement"], horizontal=True, key="disc_hc")
                v = s3 if vue == "Tous les séjours" else s3[~s3["concordance_intensite"]]
                st.dataframe(v.rename(columns={"nas": "NDA", "jp_lv_sejour": "JP lun-ven", "jp_sejour": "JP séjour"}), hide_index=True, width="stretch", height=H15)
            if not per_hdj.empty:
                hd = D["hdj"].merge(per_hdj[["rid"]], on="rid")
                hd["seuil haut (I)"] = hd["gn"].map(lambda g: R.SEUILS_HDJ.get(g, {}).get("seuil_haut"))
                hd["seuil bas (J)"] = hd["gn"].map(lambda g: R.SEUILS_HDJ.get(g, {}).get("seuil_bas"))
                st.markdown("**HDJ – score global par jour (semaine)**")
                k = st.columns(2)
                k[0].metric("RR global moyen / venue", f"{hd['rr_jour'].mean():.1f}")
                k[1].metric("Concordance intensité recalculée / GME", f"{100*hd['concordance_intensite'].mean():.1f} %")
                vue = st.radio("Afficher", ["Tous les RHS", "Discordances uniquement"], horizontal=True, key="disc_hdj")
                v = hd if vue == "Tous les RHS" else hd[~hd["concordance_intensite"]]
                st.dataframe(v[["finess", "num_sejour", "nas", "semaine", "gme", "age", "nb_jours", "rr_semaine", "rr_jour", "seuil haut (I)", "seuil bas (J)",
                                "intensite", "intensite_calculee", "concordance_intensite"]].rename(columns={"nas": "NDA", "nb_jours": "venues"}),
                             hide_index=True, width="stretch", height=H15)

        with sub[3]:
            fc = st.text_input("Filtrer un code (début)", key="fcsarr")
            v = act[act["code"].str.startswith(fc.strip().upper()) | act["code_csarr"].str.startswith(fc.strip().upper())] if fc.strip() else act
            v = v.drop(columns=["rid", "pond_trouvee"]).rename(columns={"nas": "NDA", "score_rr": "pondération totale"})
            ordre_c = ["finess", "num_sejour", "NDA", "mode_hospit", "semaine", "um", "gn", "catalogue", "code", "code_csarr", "libelle", "type_acte",
                       "intervenant", "lib_intervenant", "mod_lieu", "mod_technicite", "nb_realisations", "date_realisation", "ponderation", "majoration", "pondération totale"]
            v = v[[c for c in ordre_c if c in v.columns] + [c for c in v.columns if c not in ordre_c]]
            st.markdown("**Légende de la colonne type_acte (CSARR)** : "
                        "**D** = acte individuel dédié (un professionnel pour un patient) · "
                        "**D/ND** = acte individuel pouvant être dédié ou non dédié (patient pris en charge en même temps que d'autres) · "
                        "**C** = acte collectif (plusieurs patients, même objectif) · "
                        "**PP** = acte pluriprofessionnel (plusieurs intervenants de professions différentes) · "
                        "**A** = acte d'appareillage (fabrication, adaptation d'appareil) · "
                        "**CCAM** = acte CCAM pris en compte dans la réadaptation.")
            st.dataframe(v.head(20000), hide_index=True, width="stretch", height=H15)
            st.download_button("⬇️ Export des actes (CSV)", v.to_csv(index=False, sep=";").encode("utf-8-sig"), "actes_csarr_csar.csv")
            raw = D["csarr"]
            if not raw.empty:
                with st.expander("Tous les éléments codés CSARR (appareillage, modulateurs patient, nb réel de patients, nb d'intervenants…)"):
                    rr = avec_rhs(raw[raw["rid"].isin(set(act["rid"]))])
                    if "intervenant" in rr.columns:
                        rr.insert(list(rr.columns).index("intervenant") + 1, "lib_intervenant", rr["intervenant"].astype(str).str.zfill(2).map(INTERV).fillna(""))
                    st.dataframe(rr.drop(columns=["rid"]).rename(columns={"nas": "NDA"}).head(20000), hide_index=True, width="stretch", height=H15)

# =============================================================== CCAM
with T_CCAM:
    entete("Actes CCAM")
    src = D["ccam"]
    a = avec_rhs(src[src["rid"].isin(rids)]) if not src.empty else pd.DataFrame()
    if a.empty:
        st.info("Aucun acte CCAM pour cette sélection.")
    else:
        a["libelle"] = [R.lib_ccam(c, e) for c, e in zip(a["code"], a["ext_pmsi"])]
        f1, f2 = st.columns(2)
        fsel = f1.multiselect("Filtrer par code CCAM", sorted(a["code"].unique()), format_func=lambda c: f"{c} – {R.lib_ccam(c)[:80]}")
        if fsel:
            a = a[a["code"].isin(fsel)]
        with f2:
            a = filtre_nb_actes(a, ["finess", "num_sejour"], "CCAM", "nb_ccam")
        c = st.columns(3)
        c[0].metric("Actes CCAM", fmt(len(a))); c[1].metric("Réalisations", fmt(a["nb_realisations"].sum()))
        c[2].metric("Séjours concernés", fmt(a[["finess", "num_sejour"]].drop_duplicates().shape[0]))
        top = a.groupby(["code", "libelle"]).agg(actes=("code", "count"), réalisations=("nb_realisations", "sum"), séjours=("num_sejour", "nunique")).reset_index().sort_values("actes", ascending=False)
        st.plotly_chart(px.bar(top.head(20), x="code", y="actes", hover_data=["libelle"], title="Top 20 codes CCAM").update_layout(height=300), width="stretch")
        st.dataframe(top, hide_index=True, width="stretch", height=H15)
        st.markdown("**Séjours concernés**")
        st.dataframe(a.groupby(["finess", "num_sejour", "nas", "mode_hospit"]).agg(actes=("code", "count"), réalisations=("nb_realisations", "sum"),
                     codes=("code", lambda s: ", ".join(sorted(set(s))))).reset_index().rename(columns={"nas": "NDA"}), hide_index=True, width="stretch", height=H15)
        with st.expander("Détail des actes"):
            st.dataframe(a.drop(columns=["rid"]).rename(columns={"nas": "NDA"}), hide_index=True, width="stretch", height=H15)

# =============================================================== DÉPENDANCE
with T_DEP:
    entete("Dépendance (grille AVQ)")
    dep = sel[["rid", "finess", "num_sejour", "nas", "mode_hospit", "semaine", "lundi", "annee_pmsi", "mois_pmsi"] + DEP_VARS].copy()
    for v in DEP_VARS:
        dep[v] = pd.to_numeric(dep[v], errors="coerce")
    dep = dep[dep[DEP_VARS].notna().all(axis=1)]
    if dep.empty:
        st.info("Aucune cotation de dépendance pour cette sélection.")
    else:
        dep["score"] = dep[DEP_VARS].sum(axis=1)
        dep["dep_physique"] = dep[DEP_PHY].sum(axis=1)
        dep["dep_cognitive"] = dep[DEP_COG].sum(axis=1)
        c = st.columns(4)
        c[0].metric("RHS cotés", fmt(len(dep)))
        c[1].metric("Score AVQ global moyen (6–24)", f"{dep['score'].mean():.1f}")
        c[2].metric("Dépendance physique moyenne (4–16)", f"{dep['dep_physique'].mean():.1f}")
        c[3].metric("Dépendance cognitive moyenne (2–8)", f"{dep['dep_cognitive'].mean():.1f}")
        sub = st.tabs(["Synthèse", "Détail par séjour"])
        with sub[0]:
            cm4 = {"1": "#70ad47", "2": "#ffc000", "3": "#ed7d31", "4": "#c00000"}
            for titre, vars_, k in [("Dépendance physique", DEP_PHY, "phy"), ("Dépendance cognitive", DEP_COG, "cog")]:
                long = dep.melt(value_vars=vars_, var_name="variable", value_name="cotation")
                long["variable"] = long["variable"].map(LAB_DEP); long["cotation"] = long["cotation"].astype(int).astype(str)
                p = long.groupby(["variable", "cotation"]).size().reset_index(name="n")
                p["%"] = (100 * p["n"] / p.groupby("variable")["n"].transform("sum")).round(1)
                st.plotly_chart(px.bar(p, y="variable", x="%", color="cotation", orientation="h", text="%", color_discrete_map=cm4,
                                       category_orders={"cotation": ["1", "2", "3", "4"]},
                                       title=f"{titre} – répartition des cotations (1 = indépendance → 4 = assistance totale)")
                                .update_layout(height=260 if k == "phy" else 200), width="stretch", key=f"rep{k}")
            g = st.segmented_control("Granularité", ["Mois", "Semaine"], default="Mois", key="gdep") or "Mois"
            e = dep.assign(periode=bucket(dep, g)).groupby(["periode", "mode_hospit"])[["score", "dep_physique", "dep_cognitive"]].mean().round(2).reset_index()
            cols = st.columns(3)
            for col_, (v, t) in zip(cols, [("score", "Score AVQ global (6–24)"), ("dep_physique", "Dépendance physique (4–16)"), ("dep_cognitive", "Dépendance cognitive (2–8)")]):
                col_.plotly_chart(courbe(e, "periode", v, t, "mode_hospit"), width="stretch", key=f"evo{v}")
            for v_, t_ in [("score", "Score AVQ global (6–24)"), ("dep_physique", "Dépendance physique (4–16)"), ("dep_cognitive", "Dépendance cognitive (2–8)")]:
                st.markdown(f"**{t_} – moyenne par période**")
                st.dataframe(e.pivot_table(index="mode_hospit", columns="periode", values=v_).round(2).rename_axis("type d'hospit"), width="stretch")
        with sub[1]:
            d2s = dep.sort_values("lundi")
            agg = d2s.groupby(["finess", "num_sejour", "nas", "mode_hospit"]).agg(
                rhs_cotés=("score", "count"), première_semaine=("semaine", "first"), dernière_semaine=("semaine", "last"),
                global_ini=("score", "first"), global_fin=("score", "last"), physique_ini=("dep_physique", "first"), physique_fin=("dep_physique", "last"),
                cognitive_ini=("dep_cognitive", "first"), cognitive_fin=("dep_cognitive", "last"), global_max=("score", "max"),
                **{f"{LAB_DEP[v]} ini": (v, "first") for v in DEP_VARS}, **{f"{LAB_DEP[v]} fin": (v, "last") for v in DEP_VARS}).reset_index()
            agg["évol. globale"] = agg["global_fin"] - agg["global_ini"]
            agg["évol. physique"] = agg["physique_fin"] - agg["physique_ini"]
            agg["évol. cognitive"] = agg["cognitive_fin"] - agg["cognitive_ini"]
            evo = agg[agg["rhs_cotés"] >= 2]
            k = st.columns(4)
            k[0].metric("Séjours cotés", fmt(len(agg)))
            k[1].metric("En progrès (score global ↓)", fmt((evo["évol. globale"] < 0).sum()))
            k[2].metric("Stables", fmt((evo["évol. globale"] == 0).sum()))
            k[3].metric("En dégradation (score global ↑)", fmt((evo["évol. globale"] > 0).sum()))
            st.caption("Initial / final = 1re et dernière cotation complète dans la période. Évolution négative = gain d'autonomie.")
            st.dataframe(agg.rename(columns={"nas": "NDA"}).sort_values("évol. globale"), hide_index=True, width="stretch", height=H15)
            st.download_button("⬇️ Export dépendance par séjour (CSV)", agg.to_csv(index=False, sep=";").encode("utf-8-sig"), "dependance_sejours.csv")
            choix = st.selectbox("Voir l'évolution d'un séjour", [""] + [f"{r.finess} | {r.num_sejour} | NDA {r.nas}" for r in agg.itertuples()])
            if choix:
                f, n, _ = choix.split(" | ")
                one = dep[(dep["finess"] == f) & (dep["num_sejour"] == n)].sort_values("lundi")
                g1, g2 = st.columns(2)
                lg = one.melt(id_vars="semaine", value_vars=DEP_VARS, var_name="variable", value_name="cotation")
                lg["variable"] = lg["variable"].map(LAB_DEP)
                g1.plotly_chart(courbe(lg, "semaine", "cotation", f"Séjour {n} – cotations par variable", "variable").update_yaxes(range=[0.5, 4.5], dtick=1), width="stretch")
                ls = one.melt(id_vars="semaine", value_vars=["score", "dep_physique", "dep_cognitive"], var_name="score_type", value_name="valeur")
                g2.plotly_chart(courbe(ls, "semaine", "valeur", f"Séjour {n} – scores global, physique, cognitif", "score_type"), width="stretch")
                st.dataframe(one[["semaine"] + DEP_VARS + ["dep_physique", "dep_cognitive", "score"]].rename(columns=LAB_DEP), hide_index=True, width="stretch")

# =============================================================== DIAGNOSTICS
with T_DIAG:
    entete("Diagnostics")
    das = D["das"]
    das = das[das["rid"].isin(rids)].merge(sel[["rid", "finess", "num_sejour"]], on="rid", suffixes=("", "_r")) if not das.empty else das

    def top_diag(df, col, titre, k):
        t = df[df[col] != ""].groupby(col).agg(RHS=("rid", "count"), séjours=("num_sejour", "nunique")).reset_index().sort_values("RHS", ascending=False)
        t.insert(1, "Libellé CIM-10", t[col].map(R.lib_cim))
        t["% RHS"] = (100 * t["RHS"] / max(len(df), 1)).round(1)
        st.markdown(f"**{titre}**")
        st.plotly_chart(px.bar(t.head(15), x=col, y="RHS", hover_data=["Libellé CIM-10"]).update_layout(height=260, margin=dict(t=10)), width="stretch", key=k)
        st.dataframe(t, hide_index=True, width="stretch", height=H15)
    a, b, c = st.columns(3)
    with a: top_diag(sel, "mmp", "Manifestation morbide principale (MMP)", "mmp")
    with b: top_diag(sel, "ae", "Affection étiologique (AE)", "ae")
    with c:
        if not das.empty: top_diag(das, "das", "Diagnostics associés (DAS)", "das")
    st.divider()
    q = st.text_input("Rechercher un code CIM-10 (début, ex. Z96, I63)")
    if q.strip():
        qq = q.strip().upper().replace(".", "")
        hit = sel[sel["mmp"].str.startswith(qq) | sel["ae"].str.startswith(qq)]
        hd = das[das["das"].str.startswith(qq)] if not das.empty else das
        st.write(f"**{R.lib_cim(qq)}** — {fmt(len(hit))} RHS en MMP/AE, {fmt(len(hd))} DAS")
        st.dataframe(hit[["finess", "num_sejour", "nas", "semaine", "mode_hospit", "gme", "mmp", "ae"]].assign(
            lib_mmp=hit["mmp"].map(R.lib_cim), lib_ae=hit["ae"].map(R.lib_cim)).rename(columns={"nas": "NDA"}), hide_index=True, width="stretch", height=H15)

# =============================================================== QUALITÉ
with T_QUAL:
    st.title("Contrôles qualité")
    q = controles_qualite(RHS[RHS["finess"].isin(etab)], SEJ[SEJ["finess"].isin(etab)] if not SEJ.empty else SEJ)
    if not SEJ.empty:
        s_e = SEJ[SEJ["finess"].isin(etab) & ~SEJ["concordance_intensite"]]
        if len(s_e):
            q = pd.concat([q, s_e.assign(**{"type d'hospit": "HC"}, semaine="", gme=s_e["gme_sej"], code_retour="", NDA=s_e["nas"],
                          anomalie="HC : intensité du GME ≠ intensité recalculée par les scores RR")[q.columns]])
    if not D["hdj"].empty:
        h_e = D["hdj"][D["hdj"]["finess"].isin(etab) & ~D["hdj"]["concordance_intensite"] & ~D["hdj"]["erreur_groupage"]]
        if len(h_e):
            q = pd.concat([q, h_e.assign(**{"type d'hospit": "HDJ"}, NDA=h_e["nas"], anomalie="HDJ : intensité du GME ≠ intensité recalculée par le score RR")[q.columns]])
    if q.empty:
        st.success("Aucune anomalie détectée.")
    else:
        synth = q.groupby(["anomalie", "type d'hospit"]).size().unstack(fill_value=0)
        synth["Total"] = synth.sum(axis=1)
        st.dataframe(synth, width="stretch")
        choix = st.selectbox("Détail", sorted(q["anomalie"].unique()))
        st.dataframe(q[q["anomalie"] == choix], hide_index=True, width="stretch", height=H15)
    vers = RHS[RHS["finess"].isin(etab)]["version_rhs_groupe"].value_counts()
    st.caption("Versions de format lues : " + ", ".join(f"{k} ({fmt(v)} RHS)" for k, v in vers.items()))
