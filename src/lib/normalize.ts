/**
 * Normalise un code CIM-10 (majuscules, sans points, espaces, ni symboles †/*).
 */
export function normCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[.\s†*]/g, "");
}

/**
 * Normalise une chaîne pour la recherche plein texte insensible à la casse et aux accents.
 */
export function normSearch(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}
