# Manuel des Groupes Homogènes de Malades (GHM MCO 2026)

Ce dossier regroupe les 3 volumes officiels du **Manuel des GHM MCO 2026**, leurs versions compagnon ouvertes (`.txt` UTF-8 paginé et `.json` structuré), les 27 dossiers `CMD_*` / CSV associés du Volume 2 (`volume2cmd2026/`) ainsi que la liste des CMA MCO 2026 (`liste_cma_2026.csv`).

## Organisation

- `2026/` : PDF renommés (`ghm_2026_vol{1,2,3}_*.pdf`), compagnons `.txt`/`.json`, `volume2cmd2026/` et `liste_cma_2026.csv`.
- `latest/` : copies uniques de référence (`ghm_vol{1,2,3}.*`, `ghm_racines.json`, `ghm_diags.json`, `ghm_actes.json`, `ghm_cma.json`, `manifest.json`).

## Volumes PDF

| Vol. | Titre | Pages | Mots | Fichier | Nom d'origine |
|---:|---|---:|---:|---|---|
| 1 | Vol. 1 — Présentation & annexes | 689 | 358441 | `data/input/GHM/2026/ghm_2026_vol1_presentation_annexes.pdf` | `Volume_1.pdf` |
| 2 | Vol. 2 — CMD & GHM | 1069 | 592236 | `data/input/GHM/2026/ghm_2026_vol2_cmd_ghm.pdf` | `Volume_2.pdf` |
| 3 | Vol. 3 — Arbre de décision | 83 | 7505 | `data/input/GHM/2026/ghm_2026_vol3_arbre_decision.pdf` | `Volume_3.pdf` |

## Tables structurées (UTF-8 / JSON)

- **674 racines GHM** réparties sur **27 CMD** (`M`: 317, `C`: 247, `K`: 64, `Z`: 46)
- **33917 liens diagnostics** (357 listes `D-*`, 13322 codes CIM-10 uniques)
- **22170 liens actes CCAM** (250 listes `A-*`, 5829 actes uniques)
- **4808 codes CMA MCO 2026** (niv. 2 : 3549, niv. 3 : 732, niv. 4 : 527)

## Régénération

```bash
python3 scripts/build_ghm_companions.py
```
