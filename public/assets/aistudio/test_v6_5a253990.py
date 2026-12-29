"""Tests : python -m pytest -q  (RHS_TEST=1 après dépôt d'un RHS pour tester l'application complète)"""
import os, datetime as dt, pandas as pd, pytest
from rhs_parser import bornes_mois_pmsi
from indicateurs import sejours_hc
import referentiels as R


def test_calendrier_2026():
    assert bornes_mois_pmsi(2026, 1) == (dt.date(2025, 12, 29), dt.date(2026, 2, 1))
    assert bornes_mois_pmsi(2026, 12)[1] == dt.date(2027, 1, 3)
    assert bornes_mois_pmsi(2026, 3)[1] == dt.date(2026, 3, 29)


def _rhs(gmes):
    n = len(gmes)
    return pd.DataFrame({"finess": "970404588", "num_sejour": "1", "nas": "N1", "mode_hospit": "HC",
        "num_rhs": range(1, n + 1), "lundi": pd.date_range("2026-01-05", periods=n, freq="7D"),
        "gme": gmes, "cm": [g[:2] for g in gmes], "gn": [g[:4] for g in gmes], "intensite": [g[4] for g in gmes],
        "lourdeur": [g[5] for g in gmes], "severite": [g[6] for g in gmes], "erreur_groupage": False, "nb_jours": 7,
        "semaine": [f"S{i}" for i in range(1, n + 1)], "date_debut_sejour": pd.Timestamp("2026-01-05"),
        "date_fin_sejour": pd.NaT, "rid": range(n), "num_semaine": range(2, n + 2), "annee_pmsi": 2026, "mois_pmsi": 1,
        "presence": "1111111", "nb_jours_lv": 5, "nb_jours_we": 2, "date_naissance": pd.Timestamp("1950-01-01"),
        "age": 76, "code_retour": "000", "um": "U1", "version_rhs_groupe": "M1D"})


def test_gn_egalite_premier_rencontre():
    s = sejours_hc(_rhs(["0801TA1", "0802UB2", "0802TA1", "0801TC1"])).iloc[0]
    assert s["gn_sej"] == "0801" and s["lourdeur_sej"] == "C" and s["severite_sej"] == "2" and s["gme_heterogene"]


@pytest.mark.parametrize("code,debut", [
    ("I635", "Infarctus cérébral dû à une occlusion ou sténose"), ("G464", "Syndrome cérébelleux vasculaire"),
    ("G138", "Affections dégénératives systémiques"), ("L88", "Pyodermite gangréneuse"), ("G20", "Maladie de Parkinson"),
    ("G052", "Encéphalite, myélite"), ("T810", "Hémorragie et hématome compliquant"), ("I792", "Angiopathie périphérique")])
def test_libelles_cim(code, debut):
    assert R.lib_cim(code).startswith(debut)


def test_point_facultatif_et_position():
    assert R.lib_cim("M80.5") == R.lib_cim("M805") != ""
    assert R.lib_cim("M5416").endswith("Région lombaire")


def test_referentiels():
    assert len(R.GN_LIB) > 50 and len(R.CIM) > 10000 and len(R.CCAM) > 8000 and len(R.ponderations()) > 1000


@pytest.mark.skipif(not os.environ.get("RHS_TEST"), reason="RHS réel non déposé")
def test_app_rhs_reel():
    from streamlit.testing.v1 import AppTest
    assert not AppTest.from_file("../app.py", default_timeout=900).run().exception
