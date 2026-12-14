import type { Legend, LegendRequest } from "../../../src/shared/api";
import { LIMITS, WEEKDAYS, hourLabel, templateLegend, weekMonth } from "../../../src/shared/legend-template";

export const SYSTEM_PROMPT = `You write a short year-in-review legend for a web developer, based on their Netlify builds.

Theme: the Finnish Lapland aurora. In Finnish the northern lights are "revontulet", fox fires: a fox runs across the snow and its tail sweeps sparks into the sky. Each build is one spark. Failed deploys are sparks that fell.

Voice: plain, warm, simple English, like a friend talking. Short sentences of mixed length. Use "you". No hype, no jargon, no emoji, no em dashes, no adverbs. No "not X but Y" contrasts. No flowery lines such as "the sky kept every light". State the facts and one small image from the fox story at most per sentence.

Rules:
- Use only the numbers given in the data. Never invent, round up or calculate new numbers. Write hours in 24h form like "23:00" and use weekday and month names.
- In name, legend and captions, never use commit words. Only wordLine may mention the top commit word, in a playful way. If there is no top word, wordLine is an empty string.
- The hour and embers captions describe only the deploys Netlify still keeps. Call them "recent deploys", never "kept deploys".
- Write every number as digits, with a comma above 999, like "1,234".

Return ONLY a JSON object, no prose and no code fences:
{"name": string, "legend": string, "captions": {"sparks": string, "year": string, "hour": string, "embers": string}, "wordLine": string}

Limits:
- name: 2 to 5 words, at most ${LIMITS.nameChars} characters, like "The Midnight Fox".
- legend: 2 or 3 sentences, at most ${LIMITS.legend} characters.
- captions: one sentence each, at most ${LIMITS.caption} characters.
  - sparks: the year's total builds.
  - year: the weekly rhythm, the brightest week and the longest quiet stretch.
  - hour: the peak hour and peak weekday of kept deploys.
  - embers: failed kept deploys and how fast they recovered.
- wordLine: one sentence, at most ${LIMITS.wordLine} characters.`;

export function userMessage(req: LegendRequest): string {
  const data = {
    builds: req.builds,
    buildMinutes: req.buildMinutes,
    projects: req.projects,
    projectsStarted: req.projectsStarted,
    activeWeeks: req.activeWeeks,
    brightestWeekMonth: weekMonth(req.brightestWeek),
    brightestWeekBuilds: req.weeks[req.brightestWeek],
    longestQuietStretchWeeks: req.quietStretch,
    keptDeploys: req.keptCount,
    keptDeploysCoverDays: req.keptDays,
    peakHour: hourLabel(req.peakHour),
    peakWeekday: WEEKDAYS[req.peakWeekday],
    failedKeptDeploys: req.failed,
    medianRecoveryMinutes: req.medianRecoveryMin === null ? null : Math.round(req.medianRecoveryMin),
    topCommitWord: req.topWords[0] ?? null,
  };
  return `Data for 2026:\n${JSON.stringify(data, null, 2)}`;
}

function allowedNumbers(req: LegendRequest): Set<string> {
  const nums = [
    req.builds, req.buildMinutes, req.projects, req.projectsStarted, req.activeWeeks, req.quietStretch,
    req.keptCount, req.keptDays, req.failed, req.weeks[req.brightestWeek], req.peakHour,
    req.brightestWeek + 1, 2026, 0, 1, 24, 52, 53,
  ];
  if (req.medianRecoveryMin !== null) nums.push(Math.round(req.medianRecoveryMin));
  const set = new Set(nums.map(String));
  set.add("00");
  set.add(String(req.peakHour).padStart(2, "0"));
  return set;
}

const numbersOk = (text: string, allowed: Set<string>) =>
  (text.match(/\d[\d,]*/g) ?? []).every((m) => allowed.has(m.replace(/,/g, "").replace(/^0+(?=\d{2,})/, "")) || allowed.has(m));

const mentions = (text: string, words: string[]) => words.some((w) => new RegExp(`(^|[^a-z0-9-])${w}($|[^a-z0-9-])`, "i").test(text));

export function extractJson(text: string): unknown {
  const stripped = text.replace(/```(?:json)?/gi, "").trim();
  const start = stripped.indexOf("{");
  const end = stripped.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(stripped.slice(start, end + 1));
  } catch {
    return null;
  }
}

const clean = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

export function mergeLegend(raw: unknown, req: LegendRequest): { legend: Legend; usedAi: boolean } {
  const fallback = templateLegend(req);
  if (!raw || typeof raw !== "object") return { legend: fallback, usedAi: false };
  const o = raw as Record<string, unknown>;
  const caps = (o.captions && typeof o.captions === "object" ? o.captions : {}) as Record<string, unknown>;
  const allowed = allowedNumbers(req);
  const words = req.topWords;
  let used = 0;

  const pick = (value: unknown, max: number, fb: string, allowWords = false) => {
    const t = clean(value);
    if (!t || t.length > max || !numbersOk(t, allowed)) return fb;
    if (!allowWords && mentions(t, words)) return fb;
    used++;
    return t;
  };

  const nameRaw = clean(o.name);
  const wordCount = nameRaw.split(" ").filter(Boolean).length;
  const name = wordCount >= 2 && wordCount <= 5 ? pick(nameRaw, LIMITS.nameChars, fallback.name) : fallback.name;

  const legend: Legend = {
    name,
    legend: pick(o.legend, LIMITS.legend, fallback.legend),
    captions: {
      sparks: pick(caps.sparks, LIMITS.caption, fallback.captions.sparks),
      year: pick(caps.year, LIMITS.caption, fallback.captions.year),
      hour: pick(caps.hour, LIMITS.caption, fallback.captions.hour),
      embers: pick(caps.embers, LIMITS.caption, fallback.captions.embers),
    },
    wordLine: pick(o.wordLine, LIMITS.wordLine, fallback.wordLine, true),
  };
  return { legend, usedAi: used > 0 };
}
