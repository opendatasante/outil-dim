# Référentiels Financement SMR & IFAQ organisés

Ce dossier regroupe les documents officiels relatifs aux modalités de financement (arrêtés tarifaires SMR, notices techniques SMR, notices techniques IFAQ) classés par année, accompagnés de versions **ouvertes** (`.json` et `.txt` UTF-8).

## Structure
- `2023/` : Annexes tarifaires SMR (1er juillet 2023) + Notice IFAQ 2023 (+ compagnons `.json`/`.txt`).
- `2024/` : Annexes tarifaires SMR 2024 (reconduction 2023) + Notice IFAQ 2024 (+ compagnons `.json`/`.txt`).
- `2025/` : Annexes tarifaires SMR 2025 + Notice technique SMR 2024–2025 (`ATIH-162-5-2025`, doublon racine dédupliqué) + Notice IFAQ 2025 (+ compagnons `.json`/`.txt`).
- `2026/` : Annexes tarifaires SMR 2026 + Notice technique SMR 2026 (`ATIH-35-2-2026`) + Notice IFAQ 2026 (`ATIH-197-5-2026`) (+ compagnons `.json`/`.txt`).
- `latest/` : Copies des **dernières versions actives** utilisées par `scripts/build_smr_tarifs.py`, indexées dans `manifest.json`.

> **Note sur l'extraction texte PDF** : Les PDFs `notice_ifaq_2023`, `2024` et `2025` emploient des polices intégrées sans table `ToUnicode` exploitable par Ghostscript ; leurs compagnons `.json` indiquent explicitement `textExtractionStatus: "unavailable_font_encoding"` plutôt que de produire un texte erroné.

## Mettre à jour vers une nouvelle année (ex. 2027)
1. Créer `data/input/Financement/2027/` et y placer les fichiers renommés.
2. Ajouter l'année dans `scripts/build_financement_companions.py` et mettre à jour `latest/`.
3. Exécuter `python3 scripts/build_financement_companions.py && python3 scripts/build_smr_tarifs.py`.
