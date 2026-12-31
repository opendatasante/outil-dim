import type {
  ParsedFileFormat,
  PmsiSector,
  RhsDashboardSummary,
  RhsParseResult,
} from "./rhsTypes";

export const RHS_SHARE_HASH_PREFIX = "#rhs=";
export const RHS_SHARE_SCHEMA = "outil-dim-rhs-share" as const;
export const RHS_SHARE_VERSION = 1 as const;
export const SHARE_PBKDF2_ITERATIONS = 150_000;
const MAX_DECOMPRESSED_BYTES = 2 * 1024 * 1024;

export type RhsShareSummaryData = Omit<RhsDashboardSummary, "stays" | "issues">;

export interface RhsSharePayload {
  schema: typeof RHS_SHARE_SCHEMA;
  version: typeof RHS_SHARE_VERSION;
  title: string;
  exportedAt: string;
  source: {
    sector: PmsiSector;
    format: ParsedFileFormat;
    detectedVersion: string;
    encodingHint: string;
    parsedLines: number;
  };
  summary: RhsShareSummaryData;
}

/**
 * Construit un payload strictement agrégé (aucun numéro de séjour, aucune ligne RHS,
 * aucune anomalie individuelle) adapté au partage par lien #hash.
 */
export function buildAggregatedSharePayload(
  parsed: Pick<
    RhsParseResult,
    "fileName" | "sector" | "format" | "detectedVersion" | "encodingHint" | "parsedLines"
  >,
  summary: RhsDashboardSummary,
  options?: { title?: string; exportedAt?: string },
): RhsSharePayload {
  const cleanTitle = (options?.title || parsed.fileName || "Synthèse RHS")
    .trim()
    .slice(0, 120);

  return {
    schema: RHS_SHARE_SCHEMA,
    version: RHS_SHARE_VERSION,
    title: cleanTitle || "Synthèse RHS",
    exportedAt: options?.exportedAt || new Date().toISOString(),
    source: {
      sector: parsed.sector,
      format: parsed.format,
      detectedVersion: parsed.detectedVersion,
      encodingHint: parsed.encodingHint,
      parsedLines: parsed.parsedLines,
    },
    summary: {
      totalStays: summary.totalStays,
      totalRhs: summary.totalRhs,
      totalPresenceDays: summary.totalPresenceDays,
      totalMonFriDays: summary.totalMonFriDays,
      hcStays: summary.hcStays,
      htpStays: summary.htpStays,
      seancesStays: summary.seancesStays,
      inProgressStays: summary.inProgressStays,
      dms: summary.dms,
      dmsHistogram: summary.dmsHistogram,
      weeklyActivity: summary.weeklyActivity,
      avgAge: summary.avgAge,
      femalePct: summary.femalePct,
      malePct: summary.malePct,
      avgAvqPhy: summary.avgAvqPhy,
      avgAvqCog: summary.avgAvqCog,
      avgDasPerRhs: summary.avgDasPerRhs,
      totalCsarActs: summary.totalCsarActs,
      totalCcamActs: summary.totalCcamActs,
      avgCsarActsPerStay: summary.avgCsarActsPerStay,
      avgCsarPointsPerMonFriDay: summary.avgCsarPointsPerMonFriDay,
      cmDistribution: summary.cmDistribution.slice(0, 12),
      gnDistribution: summary.gnDistribution.slice(0, 15),
      grDistribution: summary.grDistribution,
      glDistribution: summary.glDistribution,
      gsDistribution: summary.gsDistribution,
      gmeDistribution: summary.gmeDistribution?.slice(0, 12),
      hasGmeData: summary.hasGmeData,
      hasGmtData: summary.hasGmtData,
      valorisation: summary.valorisation,
      heterogeneousGmeCount: summary.heterogeneousGmeCount,
      entriesCount: summary.entriesCount,
      exitsCount: summary.exitsCount,
      jpMismatchCount: summary.jpMismatchCount,
      hdjWeekendRhsCount: summary.hdjWeekendRhsCount,
      weeksWithoutCsarCount: summary.weeksWithoutCsarCount,
      weeksWithoutCsarPct: summary.weeksWithoutCsarPct,
      avgCsarActsPerDay: summary.avgCsarActsPerDay,
      avgCsarActsPerHtpVenue: summary.avgCsarActsPerHtpVenue,
      intensityHcDistribution: summary.intensityHcDistribution,
      intensityHtpDistribution: summary.intensityHtpDistribution,
      weekdayActivity: summary.weekdayActivity,
      avqBreakdown: summary.avqBreakdown,
      diagTop: summary.diagTop,
      rhsVersions: summary.rhsVersions,
      quality: {
        totalIssues: summary.quality.totalIssues,
        criticalCount: summary.quality.criticalCount,
        alertCount: summary.quality.alertCount,
        infoCount: summary.quality.infoCount,
        cleanStays: summary.quality.cleanStays,
        infoOnlyStays: summary.quality.infoOnlyStays,
        alertOnlyStays: summary.quality.alertOnlyStays,
        criticalStays: summary.quality.criticalStays,
        byRule: summary.quality.byRule,
      },
    },
  };
}

/** Convertit un payload agrégé en RhsDashboardSummary compatible avec les graphiques existants. */
export function sharePayloadToSummary(payload: RhsSharePayload): RhsDashboardSummary {
  return {
    ...payload.summary,
    stays: [],
    issues: [],
  };
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Validation stricte des données issues de l'ancre #rhs= (source non fiable). */
export function validateSharePayload(raw: unknown): RhsSharePayload | null {
  if (!isRecord(raw)) return null;
  if (raw.schema !== RHS_SHARE_SCHEMA || raw.version !== RHS_SHARE_VERSION) return null;
  if (typeof raw.title !== "string" || typeof raw.exportedAt !== "string") return null;
  const src = raw.source;
  const sum = raw.summary;
  if (!isRecord(src) || typeof src.parsedLines !== "number" || !isRecord(sum)) return null;
  if (
    typeof sum.totalStays !== "number" ||
    typeof sum.totalRhs !== "number" ||
    !isRecord(sum.dms) ||
    !isRecord(sum.dms.overall) ||
    !isRecord(sum.dms.hc) ||
    !isRecord(sum.dms.htp) ||
    !isRecord(sum.quality) ||
    !Array.isArray(sum.dmsHistogram) ||
    !Array.isArray(sum.weeklyActivity) ||
    !Array.isArray(sum.cmDistribution) ||
    !Array.isArray(sum.gnDistribution) ||
    !Array.isArray(sum.glDistribution) ||
    !Array.isArray(sum.gsDistribution) ||
    !Array.isArray(sum.quality.byRule)
  ) {
    return null;
  }
  return raw as unknown as RhsSharePayload;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  const b64 = btoa(binary);
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9\-_]+$/.test(input)) {
    throw new Error("Format de lien invalide.");
  }
  const padLen = (4 - (input.length % 4)) % 4;
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(padLen);
  const binary = atob(b64);
  const buf = new ArrayBuffer(binary.length);
  const out = new Uint8Array(buf);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

async function compressDeflateRaw(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const cs = new CompressionStream("deflate-raw");
  const readablePromise = new Response(cs.readable).arrayBuffer();
  const writer = cs.writable.getWriter();
  await Promise.all([
    readablePromise,
    writer.write(data).then(() => writer.close()),
  ]);
  return new Uint8Array(await readablePromise);
}

async function decompressDeflateRaw(data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const ds = new DecompressionStream("deflate-raw");
  const writer = ds.writable.getWriter();
  const writePromise = writer.write(data).then(() => writer.close());

  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > MAX_DECOMPRESSED_BYTES) {
          await reader.cancel();
          void writer.abort();
          throw new Error("Le lien partagé dépasse la taille maximale autorisée.");
        }
        chunks.push(value);
      }
    }
    await writePromise;
  } catch (err) {
    void writePromise.catch(() => {});
    throw err;
  }

  const merged = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return merged;
}

async function deriveAesKey(password: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  const enc = new TextEncoder().encode(password);
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    "raw",
    enc,
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return globalThis.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: SHARE_PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/**
 * Encode un payload agrégé dans un fragment d'ancre `#rhs=...`.
 * Si un mot de passe est fourni, le flux compressé est chiffré en AES-256-GCM.
 */
export async function encodeShareHash(
  payload: RhsSharePayload,
  options?: { password?: string },
): Promise<string> {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(payload));
  const compressed = await compressDeflateRaw(jsonBytes);
  const password = options?.password || "";

  if (!password) {
    return `${RHS_SHARE_HASH_PREFIX}v1.p.${bytesToBase64Url(compressed)}`;
  }

  const salt = new Uint8Array(new ArrayBuffer(16));
  const iv = new Uint8Array(new ArrayBuffer(12));
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);
  const key = await deriveAesKey(password, salt);
  const ciphertext = new Uint8Array(
    await globalThis.crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, compressed),
  );

  return `${RHS_SHARE_HASH_PREFIX}v1.e.${bytesToBase64Url(salt)}.${bytesToBase64Url(iv)}.${bytesToBase64Url(ciphertext)}`;
}

export type ShareHashStatus =
  | { kind: "none" }
  | { kind: "ready"; payload: RhsSharePayload; encrypted: boolean }
  | { kind: "needs_password"; rawHash: string }
  | { kind: "error"; message: string };

export function isShareHash(hash: string): boolean {
  return typeof hash === "string" && hash.startsWith(RHS_SHARE_HASH_PREFIX);
}

/**
 * Décode un fragment `#rhs=...` (optionnellement avec mot de passe pour les liens chiffrés).
 */
export async function decodeShareHash(
  hash: string,
  options?: { password?: string },
): Promise<ShareHashStatus> {
  if (!isShareHash(hash)) return { kind: "none" };
  const body = hash.slice(RHS_SHARE_HASH_PREFIX.length);
  const parts = body.split(".");
  if (parts[0] !== "v1") {
    return { kind: "error", message: "Version de lien de partage non prise en charge." };
  }

  if (parts[1] === "p" && parts.length === 3) {
    try {
      const compressed = base64UrlToBytes(parts[2]);
      const jsonBytes = await decompressDeflateRaw(compressed);
      const parsed = JSON.parse(new TextDecoder().decode(jsonBytes));
      const payload = validateSharePayload(parsed);
      if (!payload) {
        return { kind: "error", message: "Contenu du lien de partage incomplet ou invalide." };
      }
      return { kind: "ready", payload, encrypted: false };
    } catch {
      return { kind: "error", message: "Impossible de lire ce lien de partage (données corrompues)." };
    }
  }

  if (parts[1] === "e" && parts.length === 5) {
    const password = options?.password || "";
    if (!password) {
      return { kind: "needs_password", rawHash: hash };
    }
    try {
      const salt = base64UrlToBytes(parts[2]);
      const iv = base64UrlToBytes(parts[3]);
      const ciphertext = base64UrlToBytes(parts[4]);
      if (salt.byteLength !== 16 || iv.byteLength !== 12 || ciphertext.byteLength === 0) {
        return { kind: "error", message: "Lien chiffré invalide ou tronqué." };
      }
      const key = await deriveAesKey(password, salt);
      const plainBuf = await globalThis.crypto.subtle.decrypt(
        { name: "AES-GCM", iv },
        key,
        ciphertext,
      );
      const jsonBytes = await decompressDeflateRaw(new Uint8Array(plainBuf));
      const parsed = JSON.parse(new TextDecoder().decode(jsonBytes));
      const payload = validateSharePayload(parsed);
      if (!payload) {
        return { kind: "error", message: "Données déchiffrées invalides ou incomplètes." };
      }
      return { kind: "ready", payload, encrypted: true };
    } catch {
      return {
        kind: "error",
        message: "Mot de passe incorrect ou lien chiffré altéré.",
      };
    }
  }

  return { kind: "error", message: "Format de lien de partage non reconnu." };
}
