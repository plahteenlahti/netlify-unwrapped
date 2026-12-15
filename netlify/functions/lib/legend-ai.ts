import type { Legend, LegendRequest } from "../../../src/shared/api";
import { LIMITS, WEEKDAYS, hourLabel, templateLegend, weekMonth } from "../../../src/shared/legend-template";

export const SYSTEM_PROMPT = `Write a brief Netlify year in review for a developer. Use plain English. Say build, project, deploy and production deploy. Avoid metaphors, invented nicknames, motivational lines, and guesses about what a team intended. Use only supplied numbers. Counts estimated from monthly totals are estimates. If weekBasis is deploys, the build count is a count of retained deploys instead. The busiest hour and busiest weekday are independent facts about a recent sample.
Return JSON with keys name, legend, captions and wordLine. Name is a short plain report title of two to five words, up to 40 characters. Legend is a one- or two-sentence public summary of at most 320 characters. Captions is an object containing sparks (build count), year (weekly activity), hour (recent deploy times), and embers (failures). Each caption is at most 140 characters. These keys are internal. Use normal Netlify terms in every value. Only wordLine may mention a commit word. Otherwise set it to an empty string.`;

function bestReplay(req: LegendRequest) {
  return req.replay?.slice().sort((a, b) => b.avoided - a.avoided || a.minutes - b.minutes)[0];
}

export function userMessage(req: LegendRequest): string {
  const data = {
    weekBasis: req.weekBasis ?? "weekly",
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
    leadingProjectInEachReleaseWindow: req.replay,
    highestSavingAtShortestDelay: bestReplay(req),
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
    if (!t || t.length > max || (!allowWords && /\b(sparks?|embers?|fells?|fox|aurora)\b/i.test(t)) || !numbersOk(t, allowed)) return fb;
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

export function checkedReplayAdvice(raw: unknown, req: LegendRequest) {
  const best = bestReplay(req);
  if (!best || !raw || typeof raw !== "object" || !("replayAdvice" in raw)) return;
  const advice = raw.replayAdvice;
  if (!advice || typeof advice !== "object" || !("minutes" in advice) || advice.minutes !== best.minutes ||
      !("avoided" in advice) || advice.avoided !== best.avoided || !("action" in advice)) return;
  const action = clean(advice.action);
  if (!action || action.length > 240 || /[0-9$€£<>]/.test(action)) return;
  return { minutes: best.minutes, avoided: best.avoided, action };
}
