import type { GnThresholdRef, RhsDashboardSummary, RhsStay } from "./rhsTypes";

export type ThresholdStatus = "optimal" | "gap" | "no-points" | "no-acts" | "no-threshold";

export type OngoingFilter = "all" | "gap" | "close" | "optimal" | "alerts";

export type OngoingSort = "gap" | "duration" | "pointsPerDay" | "severity";

export interface ThresholdLevelEvaluation {
  code: string;
  label: string;
  /** Seuil cumulé sur le séjour (HC uniquement) */
  seuilSej: number | null;
  /** Seuil par jour ouvré (HC) ou par venue (HTP) */
  seuilJour: number | null;
  missingSej: number;
  missingJour: number;
  /** Points totaux supplémentaires pour atteindre le seuil journalier sur les jours actuels */
  missingExtraForJour: number;
  pctSej: number | null;
  pctJour: number | null;
  progressPct: number;
  reached: boolean;
  /** Nombre estimé de jours ouvrés au rythme actuel pour atteindre le seuil cumulé */
  estimatedDaysToSej: number | null;
}

export interface StayThresholdGap {
  status: ThresholdStatus;
  gn: string;
  gnLabel: string;
  currentLevel: string;
  currentLevelLabel: string;
  unitLabel: "j lun–ven" | "venue";
  pointsTotal: number;
  pointsPerDay: number | null;
  activeDays: number;
  /** Palier intermédiaire (T en HC, J en HTP) si applicable */
  intermediateTarget: ThresholdLevelEvaluation | null;
  /** Palier optimal (S en HC, I en HTP) si applicable */
  optimalTarget: ThresholdLevelEvaluation | null;
  /** Prochain palier non atteint (T avant S, J avant I, ou optimal si intermédiaire atteint) */
  nextTarget: ThresholdLevelEvaluation | null;
  /** Vrai si le séjour est à ≤ 25 % du prochain palier (progression ≥ 75 %) */
  isCloseToTarget: boolean;
  /** Ratio d'écart normalisé (0 = atteint, 1 = 100 % manquant) pour le tri par opportunité */
  gapScore: number;
  commentaire?: string;
}

export interface OngoingStayRow {
  stay: RhsStay;
  threshold: StayThresholdGap;
  /** Durée déjà écoulée / DMS des séjours terminés du même mode (%) */
  losVsDmsPct: number | null;
  referenceDms: number | null;
}

export interface OngoingMetricPair {
  key: string;
  label: string;
  unit: string;
  ongoingValue: number | null;
  globalValue: number | null;
  delta: number | null;
  maxScale: number;
  hint: string;
}

export interface OngoingSummary {
  total: number;
  hcCount: number;
  htpCount: number;
  pctOfAllStays: number;
  completedRefCount: number;
  gapCount: number;
  closeCount: number;
  optimalCount: number;
  noActsCount: number;
  noPointsCount: number;
  criticalCount: number;
  alertCount: number;
  currentLosMean: number | null;
  referenceDmsMean: number | null;
  currentHcLosMean: number | null;
  referenceHcDmsMean: number | null;
  currentHtpLosMean: number | null;
  referenceHtpDmsMean: number | null;
  ongoingPointsPerDay: number | null;
  globalPointsPerDay: number | null;
  ongoingActsPerDay: number | null;
  globalActsPerDay: number | null;
  ongoingAvqPhy: number | null;
  globalAvqPhy: number | null;
  ongoingAvqCog: number | null;
  globalAvqCog: number | null;
  ongoingDasPerRhs: number | null;
  globalDasPerRhs: number | null;
  ongoingAgeMean: number | null;
  globalAgeMean: number | null;
  comparisons: OngoingMetricPair[];
  rows: OngoingStayRow[];
}

export const HC_OFFICIAL_LEVEL_LABELS: Record<string, string> = {
  S: "Réadaptation spécialisée",
  T: "Réadaptation globale",
  U: "Réadaptation autre",
  P: "Pédiatrique",
};

export const HTP_OFFICIAL_LEVEL_LABELS: Record<string, string> = {
  I: "Réadaptation très intensive",
  J: "Réadaptation intensive",
  K: "Réadaptation modérée",
  L: "Programme / sans seuil",
  H: "Pédiatrique",
};

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function meanOrNull(vals: number[]): number | null {
  if (vals.length === 0) return null;
  return round1(vals.reduce((a, b) => a + b, 0) / vals.length);
}

function evalLevel(params: {
  code: string;
  label: string;
  seuilSej: number | null;
  seuilJour: number | null;
  pointsTotal: number;
  pointsPerDay: number | null;
  activeDays: number;
}): ThresholdLevelEvaluation {
  const { code, label, seuilSej, seuilJour, pointsTotal, pointsPerDay, activeDays } = params;
  const ppd = pointsPerDay ?? 0;

  const missingSej = seuilSej !== null ? Math.max(0, round1(seuilSej - pointsTotal)) : 0;
  const missingJour = seuilJour !== null ? Math.max(0, round1(seuilJour - ppd)) : 0;
  const missingExtraForJour =
    seuilJour !== null && activeDays > 0
      ? Math.max(0, round1(seuilJour * activeDays - pointsTotal))
      : 0;

  const pctSej =
    seuilSej !== null && seuilSej > 0
      ? Math.min(100, Math.round((pointsTotal / seuilSej) * 1000) / 10)
      : null;
  const pctJour =
    seuilJour !== null && seuilJour > 0
      ? Math.min(100, Math.round((ppd / seuilJour) * 1000) / 10)
      : null;

  const parts = [pctSej, pctJour].filter((v): v is number => v !== null);
  const progressPct = parts.length > 0 ? Math.min(...parts) : 0;

  const sejOk = seuilSej === null || pointsTotal >= seuilSej;
  const jourOk = seuilJour === null || ppd >= seuilJour;
  const reached = (seuilSej !== null || seuilJour !== null) && sejOk && jourOk;

  const estimatedDaysToSej =
    !sejOk && seuilSej !== null && ppd > 0
      ? Math.ceil((seuilSej - pointsTotal) / ppd)
      : null;

  return {
    code,
    label,
    seuilSej,
    seuilJour,
    missingSej,
    missingJour,
    missingExtraForJour,
    pctSej,
    pctJour,
    progressPct,
    reached,
    estimatedDaysToSej,
  };
}

export function evaluateStayThresholdGap(
  stay: RhsStay,
  gnThresholds?: Record<string, GnThresholdRef>,
): StayThresholdGap {
  const gn = stay.gn || (stay.gme && stay.gme.length >= 4 ? stay.gme.slice(0, 4) : "");
  const currentLevel = stay.gr && stay.gr.length >= 5 ? stay.gr[4] : stay.gme && stay.gme.length >= 5 ? stay.gme[4] : "";
  const isHtp = stay.typeHosp === "HTP";
  const unitLabel = isHtp ? "venue" : "j lun–ven";
  const activeDays = isHtp ? stay.presenceDays : stay.monFriDays;
  const pointsTotal = round1(stay.csarPointsTotal || 0);
  const pointsPerDay =
    stay.csarPointsPerMonFriDay !== null && stay.csarPointsPerMonFriDay !== undefined
      ? round1(stay.csarPointsPerMonFriDay)
      : activeDays > 0
        ? round1(pointsTotal / activeDays)
        : null;

  const ref = gn ? gnThresholds?.[gn] : undefined;
  const gnLabel = ref?.label || (gn ? `GN ${gn}` : "GN absent");
  const levelMap = isHtp ? HTP_OFFICIAL_LEVEL_LABELS : HC_OFFICIAL_LEVEL_LABELS;
  const currentLevelLabel = currentLevel ? levelMap[currentLevel] || currentLevel : "—";

  const base: StayThresholdGap = {
    status: "no-threshold",
    gn,
    gnLabel,
    currentLevel,
    currentLevelLabel,
    unitLabel,
    pointsTotal,
    pointsPerDay,
    activeDays,
    intermediateTarget: null,
    optimalTarget: null,
    nextTarget: null,
    isCloseToTarget: false,
    gapScore: 99,
    commentaire: ref?.hc?.commentaire,
  };

  if (stay.csarCount === 0) {
    return { ...base, status: "no-acts", gapScore: 5 };
  }

  let intermediateTarget: ThresholdLevelEvaluation | null = null;
  let optimalTarget: ThresholdLevelEvaluation | null = null;

  if (!isHtp && ref?.hc) {
    const hc = ref.hc;
    const hasGlob = hc.T && (hc.seuilSejGlob !== null || hc.seuilJourGlob !== null);
    const hasSpe = hc.S && (hc.seuilSejSpe !== null || hc.seuilJourSpe !== null);
    if (hasGlob) {
      intermediateTarget = evalLevel({
        code: "T",
        label: HC_OFFICIAL_LEVEL_LABELS.T,
        seuilSej: hc.seuilSejGlob,
        seuilJour: hc.seuilJourGlob,
        pointsTotal,
        pointsPerDay,
        activeDays,
      });
    }
    if (hasSpe) {
      optimalTarget = evalLevel({
        code: "S",
        label: HC_OFFICIAL_LEVEL_LABELS.S,
        seuilSej: hc.seuilSejSpe,
        seuilJour: hc.seuilJourSpe,
        pointsTotal,
        pointsPerDay,
        activeDays,
      });
    } else if (hasGlob) {
      // Si pas de niveau S, le palier optimal atteignable est T
      optimalTarget = intermediateTarget;
      intermediateTarget = null;
    }
  } else if (isHtp && ref?.hdj) {
    const hdj = ref.hdj;
    const hasJ = hdj.J && hdj.seuilBas !== null;
    const hasI = hdj.I && hdj.seuilHaut !== null;
    if (hasJ) {
      intermediateTarget = evalLevel({
        code: "J",
        label: HTP_OFFICIAL_LEVEL_LABELS.J,
        seuilSej: null,
        seuilJour: hdj.seuilBas,
        pointsTotal,
        pointsPerDay,
        activeDays,
      });
    }
    if (hasI) {
      optimalTarget = evalLevel({
        code: "I",
        label: HTP_OFFICIAL_LEVEL_LABELS.I,
        seuilSej: null,
        seuilJour: hdj.seuilHaut,
        pointsTotal,
        pointsPerDay,
        activeDays,
      });
    } else if (hasJ) {
      optimalTarget = intermediateTarget;
      intermediateTarget = null;
    }
  }

  if (stay.csarPointsTotal <= 0 && stay.csarCount > 0) {
    return {
      ...base,
      intermediateTarget,
      optimalTarget,
      nextTarget: intermediateTarget || optimalTarget,
      status: "no-points",
      gapScore: 4,
    };
  }

  if (!optimalTarget && !intermediateTarget) {
    return { ...base, status: "no-threshold", gapScore: 6 };
  }

  if (optimalTarget?.reached) {
    return {
      ...base,
      intermediateTarget,
      optimalTarget,
      nextTarget: null,
      status: "optimal",
      isCloseToTarget: false,
      gapScore: 10,
    };
  }

  const nextTarget =
    intermediateTarget && !intermediateTarget.reached ? intermediateTarget : optimalTarget;

  const progress = nextTarget ? nextTarget.progressPct : 0;
  const isCloseToTarget = progress >= 75;
  // Plus progressPct est proche de 100%, plus gapScore est petit (tri prioritaire)
  const gapScore = Math.max(0, round1((100 - progress) / 100));

  return {
    ...base,
    intermediateTarget,
    optimalTarget,
    nextTarget,
    status: "gap",
    isCloseToTarget,
    gapScore,
  };
}

export function computeOngoingSummary(
  summary: RhsDashboardSummary,
  gnThresholds?: Record<string, GnThresholdRef>,
): OngoingSummary {
  const ongoingStays = summary.stays.filter((s) => s.inProgress);
  const completedStays = summary.stays.filter((s) => !s.inProgress && Boolean(s.exitDate));
  const completedHc = completedStays.filter((s) => s.typeHosp === "HC");
  const completedHtp = completedStays.filter((s) => s.typeHosp === "HTP");

  const ongoingHc = ongoingStays.filter((s) => s.typeHosp === "HC");
  const ongoingHtp = ongoingStays.filter((s) => s.typeHosp === "HTP");

  const refDmsMean = summary.dms.overall.count > 0 ? summary.dms.overall.mean : null;
  const refHcDmsMean = summary.dms.hc.count > 0 ? summary.dms.hc.mean : null;
  const refHtpDmsMean = summary.dms.htp.count > 0 ? summary.dms.htp.mean : null;

  const currentLosMean = meanOrNull(
    ongoingStays.map((s) => s.calendarDays).filter((v) => v > 0),
  );
  const currentHcLosMean = meanOrNull(
    ongoingHc.map((s) => s.calendarDays).filter((v) => v > 0),
  );
  const currentHtpLosMean = meanOrNull(
    ongoingHtp.map((s) => s.calendarDays).filter((v) => v > 0),
  );

  // Points CSAR / j lun-ven (HC)
  const ongHcMonFri = ongoingHc.reduce((a, s) => a + s.monFriDays, 0);
  const ongHcPts = ongoingHc.reduce((a, s) => a + s.csarPointsTotal, 0);
  const ongoingPointsPerDay = ongHcMonFri > 0 ? round1(ongHcPts / ongHcMonFri) : null;
  const globalPointsPerDay = summary.avgCsarPointsPerMonFriDay;

  // Actes CSAR / j lun-ven (HC)
  const ongHcActs = ongoingHc.reduce((a, s) => a + s.csarCount, 0);
  const ongoingActsPerDay = ongHcMonFri > 0 ? round1(ongHcActs / ongHcMonFri) : null;
  const globalActsPerDay = summary.avgCsarActsPerDay ?? null;

  // Actes CSAR / venue (HTP)
  const ongHtpDays = ongoingHtp.reduce((a, s) => a + s.presenceDays, 0);
  const ongHtpActs = ongoingHtp.reduce((a, s) => a + s.csarCount, 0);
  const ongoingHtpActsPerVenue = ongHtpDays > 0 ? round1(ongHtpActs / ongHtpDays) : null;
  const globalHtpActsPerVenue = summary.avgCsarActsPerHtpVenue ?? null;

  // AVQ (dernier score connu des séjours en cours vs moy. globale des RHS)
  const ongoingAvqPhy = meanOrNull(
    ongoingStays.map((s) => s.avqPhyLast).filter((v): v is number => v !== null),
  );
  const ongoingAvqCog = meanOrNull(
    ongoingStays.map((s) => s.avqCogLast).filter((v): v is number => v !== null),
  );

  // DAS / RHS
  const ongRecs = ongoingStays.flatMap((s) => s.records);
  const ongoingDasPerRhs =
    ongRecs.length > 0
      ? round1(ongRecs.reduce((a, r) => a + r.das.length, 0) / ongRecs.length)
      : null;

  // Âge moyen
  const ongoingAgeMean = meanOrNull(
    ongoingStays.map((s) => s.age).filter((v): v is number => v !== null),
  );

  // Évaluation des seuils CSAR(R) pour chaque séjour en cours
  const rows: OngoingStayRow[] = ongoingStays.map((stay) => {
    const threshold = evaluateStayThresholdGap(stay, gnThresholds);
    const refDms =
      stay.typeHosp === "HC"
        ? refHcDmsMean
        : stay.typeHosp === "HTP"
          ? refHtpDmsMean
          : refDmsMean;
    const losVsDmsPct =
      refDms && refDms > 0 && stay.calendarDays > 0
        ? Math.round((stay.calendarDays / refDms) * 100)
        : null;
    return { stay, threshold, losVsDmsPct, referenceDms: refDms };
  });

  // Tri par défaut : écart le plus faible vers le palier (quick wins), puis durée
  rows.sort(
    (a, b) =>
      a.threshold.gapScore - b.threshold.gapScore ||
      b.stay.calendarDays - a.stay.calendarDays ||
      a.stay.numSejour.localeCompare(b.stay.numSejour),
  );

  const mkPair = (
    key: string,
    label: string,
    unit: string,
    ongoingValue: number | null,
    globalValue: number | null,
    hint: string,
    floorMax?: number,
  ): OngoingMetricPair => {
    const delta =
      ongoingValue !== null && globalValue !== null ? round1(ongoingValue - globalValue) : null;
    const rawMax = Math.max(ongoingValue ?? 0, globalValue ?? 0, floorMax ?? 0, 1);
    return { key, label, unit, ongoingValue, globalValue, delta, maxScale: rawMax, hint };
  };

  const comparisons: OngoingMetricPair[] = [
    mkPair(
      "los",
      "Durée écoulée vs DMS (terminés)",
      "j",
      currentLosMean,
      refDmsMean,
      "Séjours en cours comparés à la DMS des séjours sortis",
    ),
    mkPair(
      "csarPts",
      "Points CSAR / j lun–ven (HC)",
      "pts/j",
      ongoingPointsPerDay,
      globalPointsPerDay,
      "Intensité rééducative moyenne en hospitalisation complète",
    ),
    mkPair(
      "csarActs",
      "Actes CSAR / j lun–ven (HC)",
      "actes/j",
      ongoingActsPerDay,
      globalActsPerDay,
      "Nombre moyen d'actes par jour ouvré",
    ),
    ...(ongoingHtp.length > 0 || completedHtp.length > 0
      ? [
          mkPair(
            "htpActs",
            "Actes CSAR / venue (HTP)",
            "actes/v.",
            ongoingHtpActsPerVenue,
            globalHtpActsPerVenue,
            "Nombre moyen d'actes par venue en hospitalisation de jour",
          ),
        ]
      : []),
    mkPair(
      "avqPhy",
      "AVQ Physique (dernier score)",
      "/16",
      ongoingAvqPhy,
      summary.avgAvqPhy,
      "Dépendance physique moyenne (4 = autonome, 16 = totale)",
      16,
    ),
    mkPair(
      "avqCog",
      "AVQ Cognitif (dernier score)",
      "/8",
      ongoingAvqCog,
      summary.avgAvqCog,
      "Dépendance cognitive moyenne (2 = autonome, 8 = totale)",
      8,
    ),
    mkPair(
      "das",
      "DAS moyens / RHS",
      "DAS",
      ongoingDasPerRhs,
      summary.avgDasPerRhs,
      "Richesse du codage des diagnostics associés significatifs",
    ),
    mkPair(
      "age",
      "Âge moyen",
      "ans",
      ongoingAgeMean,
      summary.avgAge,
      "Comparaison démographique à l'ensemble du fichier",
    ),
  ];

  // Éviter avertissement variable inutilisée
  void completedHc;

  return {
    total: ongoingStays.length,
    hcCount: ongoingHc.length,
    htpCount: ongoingHtp.length,
    pctOfAllStays:
      summary.totalStays > 0 ? round1((ongoingStays.length / summary.totalStays) * 100) : 0,
    completedRefCount: completedStays.length,
    gapCount: rows.filter((r) => r.threshold.status === "gap").length,
    closeCount: rows.filter((r) => r.threshold.status === "gap" && r.threshold.isCloseToTarget).length,
    optimalCount: rows.filter((r) => r.threshold.status === "optimal").length,
    noActsCount: rows.filter((r) => r.threshold.status === "no-acts").length,
    noPointsCount: rows.filter((r) => r.threshold.status === "no-points").length,
    criticalCount: ongoingStays.filter((s) => s.worstSeverity === "critique").length,
    alertCount: ongoingStays.filter((s) => s.worstSeverity === "alerte").length,
    currentLosMean,
    referenceDmsMean: refDmsMean,
    currentHcLosMean,
    referenceHcDmsMean: refHcDmsMean,
    currentHtpLosMean,
    referenceHtpDmsMean: refHtpDmsMean,
    ongoingPointsPerDay,
    globalPointsPerDay,
    ongoingActsPerDay,
    globalActsPerDay,
    ongoingAvqPhy,
    globalAvqPhy: summary.avgAvqPhy,
    ongoingAvqCog,
    globalAvqCog: summary.avgAvqCog,
    ongoingDasPerRhs,
    globalDasPerRhs: summary.avgDasPerRhs,
    ongoingAgeMean,
    globalAgeMean: summary.avgAge,
    comparisons,
    rows,
  };
}

const SEV_ORDER: Record<string, number> = {
  critique: 0,
  alerte: 1,
  info: 2,
  ok: 3,
};

export function filterAndSortOngoingRows(
  rows: OngoingStayRow[],
  filter: OngoingFilter,
  sort: OngoingSort,
  search: string,
): OngoingStayRow[] {
  const needle = search.trim().toLowerCase();
  const filtered = rows.filter((row) => {
    if (filter === "gap" && row.threshold.status !== "gap") return false;
    if (filter === "close" && !(row.threshold.status === "gap" && row.threshold.isCloseToTarget)) {
      return false;
    }
    if (filter === "optimal" && row.threshold.status !== "optimal") return false;
    if (
      filter === "alerts" &&
      row.stay.worstSeverity !== "critique" &&
      row.stay.worstSeverity !== "alerte" &&
      row.threshold.status !== "no-acts"
    ) {
      return false;
    }
    if (needle) {
      const hay = [
        row.stay.numSejour,
        row.stay.um,
        row.stay.gme,
        row.stay.gn,
        row.stay.mmp,
        row.threshold.gnLabel,
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (sort === "duration") {
      return b.stay.calendarDays - a.stay.calendarDays || a.stay.numSejour.localeCompare(b.stay.numSejour);
    }
    if (sort === "pointsPerDay") {
      return (b.threshold.pointsPerDay ?? -1) - (a.threshold.pointsPerDay ?? -1);
    }
    if (sort === "severity") {
      return (
        (SEV_ORDER[a.stay.worstSeverity] ?? 9) - (SEV_ORDER[b.stay.worstSeverity] ?? 9) ||
        a.threshold.gapScore - b.threshold.gapScore
      );
    }
    // default: "gap"
    return (
      a.threshold.gapScore - b.threshold.gapScore ||
      b.stay.calendarDays - a.stay.calendarDays ||
      a.stay.numSejour.localeCompare(b.stay.numSejour)
    );
  });
  return sorted;
}
