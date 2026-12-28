import type { GlRuleRow } from "./pmsiExtras";

/** Normalise un code CCAM (majuscules, sans espaces, 7 ou 8 caractères) */
export function normCcamCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Retourne vrai si un code CCAM saisi (7 ou 8 car.) correspond à une entrée CMA_CCAM */
export function matchCcamEntry(
  rawInput: string,
  entry: { code: string; code7: string },
): boolean {
  const n = normCcamCode(rawInput);
  if (!n) return false;
  return n === entry.code || n === entry.code7;
}

/** Extrait l'identifiant GN à 4 chiffres depuis un libellé liste GN (ex: "0112 Accidents vasculaires") */
export function extractGnCode(gnLabel: string): string | null {
  const m = /^(\d{4})\b/.exec(gnLabel.trim());
  return m ? m[1] : null;
}

export interface CodingGuard {
  id: string;
  level: "warn" | "info" | "new2027";
  title: string;
  detail: string;
}

/**
 * Retourne des garde-fous métier PMSI 2026–2027 pour un code CIM-10 donné.
 */
export function getCodingGuardsForCode(params: {
  code: string;
  displayCode: string;
  usage?: "dagger" | "aster" | "";
  listesGn?: string[];
}): CodingGuard[] {
  const guards: CodingGuard[] = [];
  const c = params.code.toUpperCase();

  if (params.usage === "dagger") {
    guards.push({
      id: "dagger",
      level: "warn",
      title: "Double codage dague (†) / astérisque (*)",
      detail: "Ce code étiologique (†) doit être associé à un code manifestation (*) selon les règles du guide méthodologique.",
    });
  } else if (params.usage === "aster") {
    guards.push({
      id: "aster",
      level: "warn",
      title: "Code astérisque (*) — manifestation",
      detail: "Ne peut pas être codé isolément en diagnostic principal/MMP sans le code étiologique (†) correspondant.",
    });
  }

  if (c.includes("+")) {
    guards.push({
      id: "plus",
      level: "info",
      title: "Extension ATIH à signe « + » obligatoire",
      detail: "Conserver la précision après « + » lors de la saisie PMSI (ne pas tronquer à 4 caractères).",
    });
  }

  if (c.startsWith("Z966")) {
    guards.push({
      id: "z966",
      level: "warn",
      title: "Z96.6 — Affection étiologique (AE) obligatoire",
      detail: "En SMR, Z96.6 (implant articulaire) impose de renseigner une AE précisant la pathologie initiale.",
    });
  }

  if (c === "Z515" || (params.listesGn || []).some((l) => l.startsWith("2303"))) {
    guards.push({
      id: "gn2303",
      level: "warn",
      title: "GN 2303 (Soins palliatifs) — pas de niveau 2",
      detail: "Les séjours de soins palliatifs ne disposent pas de niveau de sévérité 2 ni de zone forfaitaire HC.",
    });
  }

  if (c === "Z753") {
    guards.push({
      id: "z753",
      level: "info",
      title: "Téléréadaptation HTP (Z75.3)",
      detail: "En HTP, associé à ≥ 3 actes RR/semaine et ≥ 2 types de professionnels, ouvre droit au forfait téléréadaptation (2 × GMT par journée reconstituée).",
    });
  }

  if ((params.listesGn || []).some((l) => l.startsWith("0871"))) {
    guards.push({
      id: "gn0871",
      level: "warn",
      title: "GN 0871 (Fractures multiples)",
      detail: "Vérifier que les 4 premiers caractères du DAS de fracture sont différents de ceux de la MMP et de l'AE.",
    });
  }

  if (["Z493", "Z494", "Z495", "Z5102"].includes(c)) {
    guards.push({
      id: "cim2027",
      level: "new2027",
      title: "Nouveau code CIM-10 PMSI 2027",
      detail:
        c === "Z5102"
          ? "Créé pour la prise en charge forfaitisée de radiothérapie (CMD 29, Notice ATIH-274-8-2026 p. 10 & 25)."
          : "Créé pour la réforme de financement de la dialyse (CMD 29, Notice ATIH-274-8-2026 p. 10 & 25).",
    });
  }

  return guards;
}

const LEVEL_RANK: Record<string, number> = { A: 1, B: 2, C: 3 };

function maxLevel(levels: string[]): "A" | "B" | "C" {
  let best: "A" | "B" | "C" = "A";
  for (const raw of levels) {
    const l = raw.trim().toUpperCase();
    if (l === "A" || l === "B" || l === "C") {
      if (LEVEL_RANK[l] > LEVEL_RANK[best]) best = l;
    }
  }
  return best;
}

function ageBucket(age: number): keyof GlRuleRow["age"] {
  if (age <= 3) return "0_3";
  if (age <= 12) return "4_12";
  if (age <= 17) return "13_17";
  if (age <= 60) return "18_60";
  if (age <= 70) return "61_70";
  if (age <= 75) return "71_75";
  if (age <= 80) return "76_80";
  if (age <= 85) return "81_85";
  return "86_plus";
}

function cogBucket(cog: number): keyof GlRuleRow["cog"] {
  return cog >= 7 ? "7_8" : "2_6";
}

function phyBucket(phy: number): keyof GlRuleRow["phy"] {
  if (phy >= 13) return "13_16";
  if (phy >= 9) return "9_12";
  return "4_8";
}

export interface GlEvaluationResult {
  gr: string;
  level: "A" | "B" | "C";
  reasons: string[];
  isCombined: boolean;
  pediatricWarning: boolean;
  notApplicable: boolean;
}

/**
 * Calcule le niveau de lourdeur (GL = A, B ou C) selon GL_infos.xlsx,
 * y compris les 4 règles combinées âge × dépendance physique (0109S/T, 0147S, 0148S).
 */
export function evaluateGlLevel(
  rule: GlRuleRow,
  params: {
    age: number;
    phyScore: number; // 4..16
    cogScore: number; // 2..8
    postChir: boolean; // statut post-chirurgical <= 90j
  },
): GlEvaluationResult {
  const aKey = ageBucket(params.age);
  const gKey = cogBucket(params.cogScore);
  const pKey = phyBucket(params.phyScore);

  const aVal = rule.age[aKey] || "";
  const gVal = rule.cog[gKey] || "";
  const cVal = params.postChir ? rule.chir.avec || "" : rule.chir.sans || "";
  let pVal = rule.phy[pKey] || "";

  const reasons: string[] = [];
  const candidates: string[] = [];

  if (aVal === "-" || (rule.combined && (rule.gr === "0109S" || rule.gr === "0109T") && params.age < 18)) {
    const isUnder18 = params.age < 18;
    return {
      gr: rule.gr,
      level: "A",
      reasons: [
        isUnder18
          ? `Âge < 18 ans (${params.age} ans) : non applicable à ce groupe adulte (oriente vers le groupe pédiatrique P).`
          : `Âge ≥ 18 ans (${params.age} ans) : non applicable au groupe pédiatrique ${rule.gr} (oriente vers un groupe adulte).`,
      ],
      isCombined: rule.combined,
      pediatricWarning: isUnder18,
      notApplicable: true,
    };
  }

  // Règles combinées exactes (Manuel GME 2026 / GL_infos.xlsx)
  if (rule.combined) {
    if (rule.gr === "0109S" || rule.gr === "0109T") {
      if (pKey === "9_12") {
        pVal = params.age <= 70 ? "B" : "A";
        reasons.push(`Règle combinée ${rule.gr} : phy 9–12 × âge ${params.age} ans → ${pVal}`);
      } else if (pKey === "13_16") {
        pVal = params.age <= 70 ? "C" : "B";
        reasons.push(`Règle combinée ${rule.gr} : phy 13–16 × âge ${params.age} ans → ${pVal}`);
      }
    } else if (rule.gr === "0147S" || rule.gr === "0148S") {
      if (pKey === "13_16") {
        pVal = params.age <= 80 ? "C" : "B";
        reasons.push(`Règle combinée ${rule.gr} : phy 13–16 × âge ${params.age} ans → ${pVal}`);
      }
    }
  }

  if (aVal === "A" || aVal === "B" || aVal === "C") {
    candidates.push(aVal);
    if (aVal !== "A") reasons.push(`Âge (${params.age} ans) → ${aVal}`);
  }
  if (gVal === "A" || gVal === "B" || gVal === "C") {
    candidates.push(gVal);
    if (gVal !== "A") reasons.push(`Dépendance cognitive (${params.cogScore}/8) → ${gVal}`);
  }
  if (pVal === "A" || pVal === "B" || pVal === "C") {
    candidates.push(pVal);
    if (pVal !== "A" && !rule.combined) {
      reasons.push(`Dépendance physique (${params.phyScore}/16) → ${pVal}`);
    }
  }
  if (cVal === "A" || cVal === "B" || cVal === "C") {
    candidates.push(cVal);
    if (cVal !== "A") reasons.push(`Post-chirurgical ≤ 90 j → ${cVal}`);
  }

  const level = maxLevel(candidates);
  if (reasons.length === 0) {
    reasons.push(`Aucun facteur aggravant actif → niveau ${level}`);
  }

  return {
    gr: rule.gr,
    level,
    reasons,
    isCombined: rule.combined,
    pediatricWarning: false,
    notApplicable: false,
  };
}
