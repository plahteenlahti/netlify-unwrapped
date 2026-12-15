import { WEEKS, YEAR, type YearStats } from "./types";
import { currentWeekOf, localParts, summarizeKept, weekStats, weekWindow, zonedTime, type RawDeploy } from "./aggregate";

const DAY_MS = 86_400_000;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rand: () => number, weights: number[]): number {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rand() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r < 0) return i;
  }
  return weights.length - 1;
}

const PROJECTS: { name: string; share: number; minPerBuild: number; startedThisYear?: boolean }[] = [
  { name: "aurora-docs", share: 0.22, minPerBuild: 1.6 },
  { name: "fell-api", share: 0.17, minPerBuild: 3.1 },
  { name: "kaamos-web", share: 0.15, minPerBuild: 2.4 },
  { name: "sauna-booking", share: 0.12, minPerBuild: 2.2, startedThisYear: true },
  { name: "reindeer-cms", share: 0.1, minPerBuild: 2.8 },
  { name: "lakeside-shop", share: 0.07, minPerBuild: 2.5 },
  { name: "tunturi-blog", share: 0.05, minPerBuild: 1.2 },
  { name: "revontuli-labs", share: 0.04, minPerBuild: 2.0, startedThisYear: true },
  { name: "pine-status", share: 0.03, minPerBuild: 0.8 },
  { name: "midnight-sun-campaign", share: 0.025, minPerBuild: 1.9, startedThisYear: true },
  { name: "lumi-design-system", share: 0.015, minPerBuild: 3.4, startedThisYear: true },
  { name: "archipelago-maps", share: 0.005, minPerBuild: 2.6 },
  { name: "old-landing", share: 0, minPerBuild: 1 },
  { name: "intranet-2019", share: 0, minPerBuild: 1 },
];

const WORDS = [
  "checkout",
  "hero",
  "pricing",
  "i18n",
  "search",
  "onboarding",
  "footer",
  "dark-mode",
  "newsletter",
  "booking",
  "images",
  "analytics",
];

function weekShape(w: number): number {
  if (w <= 4) return 0.45 + w * 0.08;
  if (w >= 14 && w <= 18) return 2.1;
  if (w >= 25 && w <= 27) return 0.02;
  if (w >= 28 && w <= 31) return 0.65;
  if (w >= 35 && w <= 46) return 1.3;
  if (w >= 48 && w <= 51) return 1.7;
  if (w === 52) return 0.4;
  return 1;
}

const HOUR_WEIGHTS = [
  0.6, 0.3, 0.15, 0.05, 0.05, 0.05, 0.1, 0.4, 1.2, 2.2, 2.6, 2.4, 1.6, 2.0, 2.4, 2.3, 2.0, 1.6, 1.1, 1.2, 1.8, 2.6,
  5.8, 2.2,
];
const WEEKDAY_WEIGHTS = [1.0, 1.5, 1.6, 1.45, 0.9, 0.3, 0.35];

export function demoYear(seed = 2026, now = new Date()): YearStats {
  const rand = mulberry32(seed);
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const nowMs = now.getTime();
  const currentWeek = currentWeekOf(nowMs, timeZone);

  const shape = Array.from({ length: WEEKS }, (_, w) => weekShape(w));
  const scale = 1300 / shape.reduce((a, b) => a + b, 0);
  const weeks = shape.map((s, w) => {
    if (w > currentWeek || weekWindow(w, timeZone).from > nowMs) return 0;
    return Math.max(0, Math.round(s * scale * (0.8 + 0.4 * rand())));
  });
  const builds = weeks.reduce((a, b) => a + b, 0);

  const projectBuilds = PROJECTS.map((p) => Math.round(p.share * builds));
  projectBuilds[0] += builds - projectBuilds.reduce((a, b) => a + b, 0);
  const projectMinutes = PROJECTS.map((p, i) => Math.round(projectBuilds[i] * p.minPerBuild * (0.9 + 0.2 * rand())));

  const keptStart = Math.max(nowMs - 30 * DAY_MS, zonedTime(YEAR, 0, 1, timeZone));
  const raw: RawDeploy[] = [];
  const active = PROJECTS.map((p, i) => (p.share > 0.02 ? i : -1)).filter((i) => i >= 0);
  const days = Math.max(0, Math.floor((nowMs - keptStart) / DAY_MS));
  const dayWeights: number[] = [];
  const dayStarts: number[] = [];
  for (let d = 0; d < days; d++) {
    const p = localParts(keptStart + d * DAY_MS, timeZone);
    dayStarts.push(zonedTime(p.year, p.month, p.day, timeZone));
    dayWeights.push(WEEKDAY_WEIGHTS[p.weekday]);
  }
  const target = days ? 170 + Math.floor(rand() * 30) : 0;
  for (let i = 0; i < target; i++) {
    const day = dayStarts[pick(rand, dayWeights)];
    const at = day + pick(rand, HOUR_WEIGHTS) * 3_600_000 + Math.floor(rand() * 3_600_000);
    if (at > nowMs) continue;
    const project = PROJECTS[active[pick(rand, active.map((j) => PROJECTS[j].share))]].name;
    const failed = rand() < 0.12;
    const production = i % 4 !== 0;
    raw.push({ at, failed, project, publish: production && !failed ? { project, at } : undefined });
    if (production && !failed && i % 13 === 0) {
      for (const minutes of [12, 39]) {
        const followUp = at + minutes * 60_000;
        if (followUp <= nowMs) raw.push({ at: followUp, failed: false, project, publish: { project, at: followUp } });
      }
    }
    if (failed) {
      const fixAt = at + Math.round((5 + rand() * 18) * 60_000);
      if (fixAt <= nowMs) raw.push({ at: fixAt, failed: false, project });
    }
  }

  const topProjects = PROJECTS.map((p, i) => ({ name: p.name, builds: projectBuilds[i], minutes: projectMinutes[i] }))
    .filter((p) => p.builds > 0)
    .sort((a, b) => b.builds - a.builds)
    .slice(0, 5);

  return {
    source: "demo",
    firstName: "Aino",
    teamName: "Northwind Studio",
    timeZone,
    generatedAt: nowMs,
    currentWeek,
    totals: {
      builds,
      buildMinutes: projectMinutes.reduce((a, b) => a + b, 0),
      projects: PROJECTS.length,
      projectsWithBuilds: projectBuilds.filter((b) => b > 0).length,
      projectsStarted: PROJECTS.filter((p) => p.startedThisYear).length,
    },
    weeks,
    weekBasis: "weekly",
    ...weekStats(weeks, currentWeek),
    kept: summarizeKept(raw, nowMs, timeZone),
    topProjects,
    topWords: [...WORDS],
    notes: ["This is a demo year for Northwind Studio, a made-up team."],
  };
}
