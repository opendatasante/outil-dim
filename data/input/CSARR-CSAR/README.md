# Référentiels CSARR / CSAR — Archive structurée

Ce dossier centralise l'ensemble des versions archivées du CSARR et du CSAR, leurs compagnons ouverts (JSON / TXT UTF-8) et un point d'entrée unique `latest/` utilisé par les scripts de génération.

## Arborescence
- `2025/` : CSAR 2025 v1 (février), CSAR 2025 v2 (avril), CSARR 2025 (fichier complémentaire + liste analytique `.xls`).
- `2026/` : Guide CSAR 2026 v1, tables de transcodage/pondérations 2026, copie de `CSAR_infos.xlsx` (provisoire 05/01/2026), CSARR 2026 (fichier complémentaire, PDF provisoire + Annexe V BO `csarr_2026_bo_annexe_v.pdf` / `.txt`).
- `2027/` : CSAR 2027 (fichier associé officiel, guide provisoire V1, mémo tous métiers), CSARR 2027 (fichier complémentaire), et `fiches_metiers/` (25 fiches PDF par profession).
- `latest/` : Copies des dernières versions actives utilisées par `scripts/build_pmsi_extras.py` (référencées dans `manifest.json`).

## Régénération
```bash
python3 scripts/build_csar_companions.py
python3 scripts/build_pmsi_extras.py
```
