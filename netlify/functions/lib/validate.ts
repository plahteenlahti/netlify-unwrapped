import type { LegendRequest } from "../../../src/shared/api";

const SMALL = 32767;
const BIG = 10_000_000;

const INT_FIELDS: Record<string, [number, number]> = {
  builds: [0, BIG],
  buildMinutes: [0, BIG],
  projects: [0, 100_000],
  projectsStarted: [0, 100_000],
  activeWeeks: [0, 53],
  brightestWeek: [0, 52],
  quietStretch: [0, 53],
  peakHour: [0, 23],
  peakWeekday: [0, 6],
  keptCount: [0, BIG],
  keptDays: [0, 100_000],
  failed: [0, BIG],
};

const ARRAY_FIELDS: Record<string, [number, number]> = {
  weeks: [53, SMALL],
  hours: [24, SMALL],
  weekdays: [7, BIG],
};

const ALLOWED_KEYS = new Set([...Object.keys(INT_FIELDS), ...Object.keys(ARRAY_FIELDS), "medianRecoveryMin", "topWords", "replay", "weekBasis"]);

const WORD = /^[a-z0-9-]{2,20}$/;

const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

export function validateLegendRequest(body: unknown): LegendRequest | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const o = body as Record<string, unknown>;
  for (const k of Object.keys(o)) if (!ALLOWED_KEYS.has(k)) return null;
  for (const [k, [min, max]] of Object.entries(INT_FIELDS)) if (!isInt(o[k], min, max)) return null;
  for (const [k, [len, max]] of Object.entries(ARRAY_FIELDS)) {
    const a = o[k];
    if (!Array.isArray(a) || a.length !== len || !a.every((v) => isInt(v, 0, max))) return null;
  }
  const m = o.medianRecoveryMin;
  if (m !== null && !(typeof m === "number" && Number.isFinite(m) && m >= 0 && m <= BIG)) return null;
  const w = o.topWords;
  if (!Array.isArray(w) || w.length > 12 || !w.every((x) => typeof x === "string" && WORD.test(x))) return null;
  if (o.weekBasis !== undefined && !["monthly", "weekly", "deploys"].includes(String(o.weekBasis))) return null;
  if (o.replay !== undefined) {
    if (!Array.isArray(o.replay) || o.replay.length > 3) return null;
    const seen = new Set<number>();
    for (const r of o.replay) {
      if (!r || typeof r !== "object" || Object.keys(r).some(k => !["minutes", "publishes", "avoided", "groups"].includes(k))) return null;
      if (![15, 30, 60].includes(r.minutes) || seen.has(r.minutes)) return null;
      if (!isInt(r.publishes, 2, Number(o.keptCount)) || !isInt(r.avoided, 1, r.publishes - 1) ||
          !isInt(r.groups, 1, Math.min(r.avoided, r.publishes - r.avoided))) return null;
      seen.add(r.minutes);
    }
  }
  return {
    ...(o as LegendRequest),
    weeks: [...(o.weeks as number[])],
    hours: [...(o.hours as number[])],
    weekdays: [...(o.weekdays as number[])],
    topWords: [...(w as string[])],
  };
}

const NAME = /^[\p{L}][\p{L} '\-]{0,23}$/u;

export function validateFirstName(v: unknown): { ok: true; value: string | null } | { ok: false } {
  if (v === undefined || v === null) return { ok: true, value: null };
  if (typeof v !== "string") return { ok: false };
  const t = v.trim().replace(/\s+/g, " ");
  if (t === "") return { ok: true, value: null };
  return NAME.test(t) ? { ok: true, value: t } : { ok: false };
}

export const POSTER_MAX_BYTES = 600 * 1024;
const B64 = /^[A-Za-z0-9+/]+={0,2}$/;

export function validatePoster(v: unknown): { ok: true; value: string | null } | { ok: false } {
  if (v === undefined || v === null || v === "") return { ok: true, value: null };
  if (typeof v !== "string" || !v.startsWith("/9j/") || v.length % 4 !== 0 || !B64.test(v)) return { ok: false };
  const pad = v.endsWith("==") ? 2 : v.endsWith("=") ? 1 : 0;
  const bytes = (v.length / 4) * 3 - pad;
  return bytes <= POSTER_MAX_BYTES ? { ok: true, value: v } : { ok: false };
}

export const SKY_ID = /^[0-9A-Za-z]{10}$/;
