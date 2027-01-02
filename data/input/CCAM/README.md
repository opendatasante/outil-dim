# CCAM descriptive à usage PMSI — Archive structurée

Ce dossier regroupe les fichiers officiels de la CCAM descriptive à usage PMSI, leurs compagnons ouverts (`.txt` UTF-8 / `.json`) et un point d'entrée `latest/`.

## Organisation

- `2026/` :
  - `ccam_2026_descriptive_bo_annexe_ii.pdf` (+ `.txt`) — Annexe II JO, CCAM descriptive 2026 (1 220 p.).
  - `ccam_2026_v3_actualisation.pdf` (+ `.txt`) — Note d'actualisation V3 2026 (JO du 07/10/2026, CCAM V85).
  - `ccam_2026_format_v2.pdf` (+ `.txt`) — Spécification technique du format CCAM descriptive V2.
  - `ccam_2026_v3_liste_analytique.xlsx` (+ `.json`) — Liste analytique complète V3 2026.
  - `ccam_2026_v3_fichier_complementaire.xlsx` (+ `.json`) — Fichier complémentaire V3 2026 (ICR, listes FG MCO).
- `latest/` : Copies des dernières versions actives (indexées dans `latest/manifest.json`).

## Régénération

```bash
python3 scripts/build_remaining_companions.py
```
