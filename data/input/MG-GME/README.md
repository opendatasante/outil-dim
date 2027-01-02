# Manuel des Groupes Médicoéconomiques (MG-GME SMR) — Référentiel versionné

Ce dossier regroupe les 3 volumes des éditions provisoires **2025** et **2026** du Manuel des GME (SMR), accompagnés de leurs versions compagnon ouvertes (`.txt` UTF-8 paginé et `.json` structuré).

> **Note de périmètre** : les 3 volumes du **Manuel des GHM (MCO 2026)** ont été classés séparément dans `data/input/GHM/` (onglet **GHM**).

## Organisation

- `2025/` : édition provisoire 2025 (Vol. 1, 2 et 3) + édition définitive BO (`mg_gme_2025_vol{1,2,3}_bo.pdf` / `.txt`).
- `2026/` : édition provisoire 2026 (Vol. 1, 2 et 3) + `fichiers_associes/` (11 fichiers associés provisoires du 05/01/2026 + compagnons `.json` / `.utf8.txt`).
- `latest/` : copies uniques de la dernière version (2026) avec `manifest.json` et `fichiers_associes/`.

## Fichiers archivés

| Année | Vol. | Titre | Pages | Mots | Fichier | Nom d'origine |
|---|---:|---|---:|---:|---|---|
| 2025 | 1 | Vol. 1 — Principes & annexes | 84 | 23135 | `data/input/MG-GME/2025/mg_gme_2025_vol1_provisoire.pdf` | `mg_gme_2025_vol1_provisoire.pdf` |
| 2025 | 2 | Vol. 2 — Description CM & GN | 235 | 114709 | `data/input/MG-GME/2025/mg_gme_2025_vol2_provisoire.pdf` | `mg_gme_2025_vol2_provisoire.pdf` |
| 2025 | 3 | Vol. 3 — Annexes volumineuses | 648 | 744589 | `data/input/MG-GME/2025/mg_gme_2025_vol3_provisoire.pdf` | `mg_gme_2025_vol3_provisoire_0.pdf` |
| 2026 | 1 | Vol. 1 — Principes & annexes | 84 | 23088 | `data/input/MG-GME/2026/mg_gme_2026_vol1_provisoire.pdf` | `mg_gme_2026_vol1_provisoire.pdf` |
| 2026 | 2 | Vol. 2 — Description CM & GN | 235 | 114460 | `data/input/MG-GME/2026/mg_gme_2026_vol2_provisoire.pdf` | `mg_gme_2026_vol2_provisoire.pdf` |
| 2026 | 3 | Vol. 3 — Annexes volumineuses | 647 | 749655 | `data/input/MG-GME/2026/mg_gme_2026_vol3_provisoire.pdf` | `mg_gme_2026_vol3_provisoire.pdf` |

## Régénération

```bash
python3 scripts/build_mg_gme_companions.py
```
