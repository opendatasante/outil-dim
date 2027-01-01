# Notices techniques PMSI organisées

Ce dossier regroupe les notices techniques PMSI (MCO, HAD, SMR, Psychiatrie), la notice complémentaire de recueil/transmission/validation et la note sur les codes géographiques PMSI, classées par année et accompagnées de versions **ouvertes** (`.txt` UTF-8 et `.json` structuré).

## Structure

- `2025/`
  - `notice_technique_pmsi_2025_506_6_2024_initiale.pdf` (N° ATIH-506-6-2024, 20 déc. 2024)
  - `notice_technique_pmsi_2025_506_6_2024_modif_1_fev2025.pdf` (1re modification, 20 fév. 2025)
  - `notice_technique_pmsi_2025_506_6_2024_modif_2_mar2025.pdf` (2e modification, 21 mars 2025)
  - `notice_technique_complementaire_pmsi_2025_31_1_2025.pdf` (N° ATIH-31-1-2025, 26 fév. 2025)
  - `notice_codegeo_pmsi_2025.docx` (Note ATIH — Codes géographiques PMSI, 12 juin 2025)
- `2027/`
  - `notice_technique_pmsi_2027_274_8_2026.pdf` (N° ATIH-274-8-2026, 18 nov. 2026)
- `latest/` : copies des dernières versions actives (notice PMSI 2027, notice complémentaire 2025, note codegéo 2025) + `manifest.json`.

> **Note** : aucune notice technique PMSI annuelle 2026 n'était présente dans `data/input/`.

## Ajouter une nouvelle campagne (ex. 2028)

1. Créer `data/input/Notices-Techniques/2028/` et y placer le PDF renommé.
2. Ajouter l'entrée dans `scripts/build_notices_companions.py` et relancer :
   `python3 scripts/build_notices_companions.py`
