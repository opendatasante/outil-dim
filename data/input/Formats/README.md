# Formats ATIH PMSI — Référentiel versionné

Ce dossier regroupe les classeurs officiels de description des formats PMSI (`.xlsx`) accompagnés de leurs versions compagnon ouvertes (`.json` structuré et `.txt` UTF-8 délimité par `;`).

## Organisation

- `2026/standard/` : formats de recueil MCO, HAD, SMR, Psychiatrie (campagne 2026).
- `2026/anonymes/` : formats anonymes DRUIDES (RSA, RAPSS, RHA, RPSA, R3A, ANO, RSFA…).
- `2026/visual/` : formats de restitution Visual e-PMSI (Qualité, Valo, Groupage, Non Valo).
- `2027/standard/` : formats de recueil MCO, HAD, SMR, Psychiatrie (campagne 2027).
- `latest/` : copies uniques de la dernière version disponible de chaque famille (avec `manifest.json`).

## Fichiers archivés

| Campagne | Famille | Champ | Feuilles | Champs | Fichier | Nom d'origine |
|---|---|---|---:|---:|---|---|
| 2026 | Formats de recueil | MCO | 45 | 1209 | `data/input/Formats/2026/standard/formats_mco_2026.xlsx` | `formats_mco_2026.xlsx` |
| 2026 | Formats de recueil | HAD | 24 | 690 | `data/input/Formats/2026/standard/formats_had_2026.xlsx` | `formats_had_2026_0.xlsx` |
| 2026 | Formats de recueil | SMR | 29 | 824 | `data/input/Formats/2026/standard/formats_smr_2026.xlsx` | `formats_smr_2026.xlsx` |
| 2026 | Formats de recueil | Psychiatrie | 20 | 472 | `data/input/Formats/2026/standard/formats_psy_2026.xlsx` | `formats_psy_2026_0.xlsx` |
| 2027 | Formats de recueil | MCO | 44 | 1007 | `data/input/Formats/2027/standard/formats_mco_2027.xlsx` | `Formats_MCO_2027.xlsx` |
| 2027 | Formats de recueil | HAD | 24 | 691 | `data/input/Formats/2027/standard/formats_had_2027.xlsx` | `Formats_HAD_2027.xlsx` |
| 2027 | Formats de recueil | SMR | 29 | 824 | `data/input/Formats/2027/standard/formats_smr_2027.xlsx` | `Formats_SMR_2027.xlsx` |
| 2027 | Formats de recueil | Psychiatrie | 20 | 472 | `data/input/Formats/2027/standard/formats_psy_2027.xlsx` | `Formats_PSY_2027.xlsx` |
| 2026 | Formats anonymes (DRUIDES) | MCO | 45 | 2170 | `data/input/Formats/2026/anonymes/formats_anonymes_mco_2026.xlsx` | `formats_anonymes_mco_2026_0.xlsx` |
| 2026 | Formats anonymes (DRUIDES) | HAD | 20 | 1053 | `data/input/Formats/2026/anonymes/formats_anonymes_had_2026.xlsx` | `formats_anonymes_had_2026.xlsx` |
| 2026 | Formats anonymes (DRUIDES) | SMR | 20 | 1539 | `data/input/Formats/2026/anonymes/formats_anonymes_smr_2026.xlsx` | `formats_anonymes_smr_2026.xlsx` |
| 2026 | Formats anonymes (DRUIDES) | Psychiatrie | 19 | 608 | `data/input/Formats/2026/anonymes/formats_anonymes_psy_2026.xlsx` | `formats_anonymes_psy_2026.xlsx` |
| 2026 | Formats Visual (e-PMSI) | MCO | 7 | 387 | `data/input/Formats/2026/visual/formats_visual_mco_2026.xlsx` | `formats_visual_mco_2026_0.xlsx` |
| 2026 | Formats Visual (e-PMSI) | HAD | 4 | 22 | `data/input/Formats/2026/visual/formats_visual_had_2026.xlsx` | `formats_visual_had_2026.xlsx` |
| 2026 | Formats Visual (e-PMSI) | SMR | 1 | 150 | `data/input/Formats/2026/visual/formats_visual_smr_2026.xlsx` | `formats_visual_smr_2026_0.xlsx` |
| 2026 | Formats Visual (e-PMSI) | Psychiatrie | 2 | 19 | `data/input/Formats/2026/visual/formats_visual_psy_2026.xlsx` | `formats_visual_psy_2026.xlsx` |

## Régénération

```bash
python3 scripts/build_formats_companions.py
```

> **Note de couverture** : seuls les formats de recueil standard sont présents pour 2027 dans les sources importées. Les classeurs `anonymes` et `visual` correspondent à la campagne 2026.
