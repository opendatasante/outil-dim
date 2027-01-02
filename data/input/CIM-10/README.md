# Référentiels CIM-10 FR organisés

Ce dossier regroupe les différentes éditions CIM-10 FR présentes dans `data/input/`, classées par année, accompagnées de versions **ouvertes** (`.json` et `.txt` UTF-8) générées depuis les sources XML/PDF/TXT.

## Structure

- `2019/` : ClaML 2019 XML (`cim10_fr_2019_claml.xml`), DTD, documentation ClaML et compagnons `.json` / `.txt`.
- `2025/` : ClaML 2025 XML (`cim10_fr_2025_claml.xml`), Volume 1 PMSI 2025 PDF (provisoire + BO Santé n°14 du 27/06/2025 `cim10_fr_2025_pmsi_bo.pdf` / `.txt`), note de MAJ 2025 et compagnons `.json` / `.txt`.
- `2026/` : Volume 1 PMSI 2026 PDF, fiche détaillée CGTS/SEM (déc. 2026) et compagnons `.json` / `.txt`.
- `2027/` : Nomenclature `LIBCIM10MULTI` 2027 (complet, ch20, sauf ch20), documentation du kit, note `Info_MAJ_CIM10_2027` et compagnons `.json` / `.txt`.
- `latest/` : Copies des **dernières versions actives** utilisées par les scripts de build (`build_cim10_data.py`), indexées dans `manifest.json`.

## Mettre à jour vers une nouvelle année (ex. 2028)

1. Créer un dossier `data/input/CIM-10/2028/` et y placer les fichiers officiels renommés.
2. Mettre à jour les chemins dans `scripts/build_cim10_companions.py` et copier les dernières versions dans `latest/`.
3. Exécuter `python3 scripts/build_cim10_companions.py && python3 scripts/build_cim10_data.py`.
