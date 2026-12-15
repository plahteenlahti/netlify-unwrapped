import type { ReplayEvidence } from "../data/replay";

/** What the browser sends to POST /api/legend. Numbers only, plus private commit words. */
export type LegendRequest = {
  replay?: ReplayEvidence[];
  weekBasis?: "weekly" | "monthly" | "deploys";
  builds: number;
  buildMinutes: number;
  projects: number;
  projectsStarted: number;
  activeWeeks: number;
  brightestWeek: number;
  quietStretch: number;
  weeks: number[]; // 53 ints
  hours: number[]; // 24 ints
  weekdays: number[]; // 7 ints
  peakHour: number;
  peakWeekday: number;
  keptCount: number;
  keptDays: number;
  failed: number;
  medianRecoveryMin: number | null;
  topWords: string[]; // max 12, [a-z0-9-]{2,20}
};

export type Legend = {
  /** Name of the aurora, 2-5 words, e.g. "The Midnight Fox". */
  name: string;
  /** 2-3 sentences, max 320 chars. Uses numbers only, never commit words. */
  legend: string;
  /** One sentence each, max 140 chars. */
  captions: { sparks: string; year: string; hour: string; embers: string };
  /** Private line about the top commit word. Never stored. */
  wordLine: string;
};

export type ReplayAdvice = { minutes: number; avoided: number; action: string };

export type LegendResponse = {
  replayAdvice?: ReplayAdvice;
  legend: Legend;
  source: "ai" | "template";
  /** Signed share token: base64url(JSON SkyPayload) + "." + base64url(HMAC-SHA256). */
  token: string;
};

/** The data a share stores. Signed by /api/legend so the client cannot change it. */
export type SkyPayload = {
  name: string;
  legend: string;
  sparks: number;
  fallen: number;
  projects: number;
  buildMinutes: number;
  peakHour: number;
  weeks: number[];
  hours: number[];
  iat: number;
};

export type ShareRequest = {
  token: string;
  /** Optional, letters/space/-/' only, max 24 chars. Shown only on the sky's own page. */
  firstName?: string;
  /** JPEG as base64 (no data: prefix), max 600 KB decoded. */
  poster?: string;
};

export type SharedSky = {
  id: string;
  createdAt: string;
  name: string;
  legend: string;
  firstName: string | null;
  sparks: number;
  fallen: number;
  projects: number;
  buildMinutes: number;
  peakHour: number;
  weeks: number[];
  hours: number[];
  hasPoster: boolean;
};

/** GET /api/skies → gallery for the landing page (no first names). */
export type Gallery = {
  skies: Omit<SharedSky, "firstName" | "legend">[];
  /** Sum of weeks over all shared skies, 53 ints. */
  weeks: number[];
  total: number;
};
