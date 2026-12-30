export interface CimSubdivisionRule {
  deb: string;
  fin: string;
  q4: string | null;
  pos: number;
  sub: Record<string, string>;
}

export interface CimSubdivisionMatch {
  range: string;
  pos: number;
  q4: string | null;
  selectedKey: string | null;
  entries: { key: string; label: string; isSelected: boolean }[];
}

/**
 * Filtre et résout les règles officielles de subdivision CIM-10 2027 (4e, 5e ou 6e caractère)
 * applicables à un code normalisé (sans point, ex. "E119", "F1024", "S7200").
 */
export function matchCimSubdivisions(
  rawCode: string,
  rules: CimSubdivisionRule[],
): CimSubdivisionMatch[] {
  const code = (rawCode || "").replace(/[.\s†*]/g, "").toUpperCase();
  if (!/^[A-Z]\d{2}/.test(code)) return [];
  const cat3 = code.slice(0, 3);
  const q4Char = code.length >= 4 ? code[3] : null;

  const matches: CimSubdivisionMatch[] = [];
  for (const r of rules) {
    if (cat3 < r.deb || cat3 > r.fin) continue;
    if (r.q4 !== null && q4Char !== null && r.q4 !== q4Char) continue;
    // Sur une catégorie 3 car. (ex. F10), affiche d'abord pos. 4 (et masque les sous-règles q4 spécifiques sauf si code ≥ 4 car.)
    if (r.q4 !== null && q4Char === null) continue;

    // Clé sélectionnée : on teste la longueur la plus précise possible (ex. "40" avant "4")
    const tail = code.length >= r.pos ? code.slice(r.pos - 1) : "";
    let selectedKey: string | null = null;
    if (tail) {
      const sortedKeys = Object.keys(r.sub).sort((a, b) => b.length - a.length);
      for (const k of sortedKeys) {
        if (tail.startsWith(k)) {
          selectedKey = k;
          break;
        }
      }
    }

    const entries = Object.entries(r.sub)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, label]) => ({
        key,
        label,
        isSelected: key === selectedKey,
      }));

    matches.push({
      range: r.deb === r.fin ? r.deb : `${r.deb}–${r.fin}`,
      pos: r.pos,
      q4: r.q4,
      selectedKey,
      entries,
    });
  }

  return matches.sort((a, b) => a.pos - b.pos || (a.q4 || "").localeCompare(b.q4 || ""));
}
