# Pilotage SMR – Groupe Runésens (v6)

Tableau de bord PMSI SMR open source (Python · Streamlit · Plotly · SQLite) alimenté par les RHS groupés.

## Lancement
- **Windows** : double-clic sur `lancer_tdb.bat` puis http://localhost:8501
- **NAS / Docker** : `docker compose up -d --build` → http://IP_DU_NAS:8501
- **Mise à jour v5 → v6 sur NAS** : sauvegarder `data/`, remplacer les fichiers (garder `data/`), `docker compose up -d --build`,
  puis redéposer les RHS (nouveaux libellés et indicateurs).

## Nouveautés v6
- Thème clair / foncé / système (barre latérale). Le choix s'applique au serveur : sur un NAS partagé, chacun peut aussi
  utiliser le menu ⋮ › Settings de son navigateur.
- Filtres « Nb d'actes CSARR/CSAR par journée » et « Nb d'actes CCAM par journée » (moyenne du séjour sur la période).
- Onglet « Durée de séjour » : DMS, médiane, P25-P75, classes de durée, évolution, par CM/GN, entrées/sorties par jour.
- Libellés CIM-10 : CIM-10 FR 2027 à usage PMSI (source principale) + CoCoA ; point facultatif (M80.5 = M805) ;
  codes étendus composés avec les subdivisions (localisation, 5e/6e caractère).
- Évolution : tableaux sous les graphiques, entrées/sorties, venues par séjour HDJ, intensité HDJ en % et en nombre.

## Tests
`python -m pytest -q tests`
