# Référentiels transversaux PMSI — Archive structurée

Ce dossier regroupe les référentiels transversaux ATIH (hors CIM-10, GHM, GME et CSAR(R)) avec leurs compagnons JSON ouverts.

## Organisation

- `2026/` :
  - `codepost_2026.xlsx` (+ `.json`) — Table des codes postaux / codes géographiques PMSI 2026.
- `2027/` :
  - `ghpc_2027.xlsx` (+ `.json`) — Référentiel des Groupes homogènes de prise en charge (GHPC) HAD 2027.

## Régénération

```bash
python3 scripts/build_remaining_companions.py
```
