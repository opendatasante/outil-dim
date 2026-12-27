export const MCO_LABELS: Record<string, string> = {
  "0": "Autorisé DP, DR et DAS",
  "1": "Interdit DP & DR (DAS seul)",
  "2": "Interdit en DP seul (autorisé DR / DAS)",
  "3": "Code père non utilisable (extension requise)",
  "4": "Interdit en DP et DR (séquelles / cause)",
};

export const SSR_LABELS: Record<string, string> = {
  OOO: "Autorisé MMP, AE et DAS",
  ONO: "Autorisé MMP et DAS (interdit AE)",
  NOO: "Autorisé AE et DAS (interdit MMP)",
  NNO: "Autorisé DAS uniquement",
  NNN: "Non utilisable (code père)",
};

export const PSY_LABELS: Record<string, string> = {
  "0": "Utilisable en DP / DA",
  "1": "Restriction d'usage PSY",
  "3": "Code père non utilisable",
};

export function decodeSsrPositions(ssr: string) {
  const s = (ssr || "").padEnd(3, "-");
  return {
    mmp: s[0] === "O",
    ae: s[1] === "O",
    das: s[2] === "O",
  };
}

export const RUBRIC_META: Record<string, { label: string; color: string }> = {
  inclusion: { label: "Inclusions", color: "emerald" },
  exclusion: { label: "Exclusions", color: "rose" },
  "coding-hint": { label: "Conseils de codage", color: "amber" },
  definition: { label: "Définitions", color: "sky" },
  note: { label: "Notes", color: "slate" },
  text: { label: "Texte", color: "slate" },
  introduction: { label: "Introduction", color: "slate" },
  footnote: { label: "Note de bas de page", color: "slate" },
};
