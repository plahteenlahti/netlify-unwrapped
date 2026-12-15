import type { Publish } from "./replay";
import { WEEKS, YEAR, type KeptDeploy, type YearStats } from "./types";

const DAY_MS = 86_400_000;
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    formatters.set(timeZone, f);
  }
  return f;
}

export type LocalParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number;
};

export function localParts(t: number, timeZone: string): LocalParts {
  const p: Record<string, number> = {};
  for (const { type, value } of formatter(timeZone).formatToParts(new Date(t))) {
    if (type !== "literal") p[type] = Number(value);
  }
  const month = p.month - 1;
  const weekday = (new Date(Date.UTC(p.year, month, p.day)).getUTCDay() + 6) % 7;
  return { year: p.year, month, day: p.day, hour: p.hour % 24, minute: p.minute, second: p.second, weekday };
}

function offsetMs(t: number, timeZone: string): number {
  const p = localParts(t, timeZone);
  const wall = Date.UTC(p.year, p.month, p.day, p.hour, p.minute, p.second);
  return wall - Math.floor(t / 1000) * 1000;
}

export function zonedTime(
  year: number,
  month: number,
  day: number,
  timeZone: string,
  hour = 0,
  minute = 0,
): number {
  const wall = Date.UTC(year, month, day, hour, minute);
  let t = wall - offsetMs(wall, timeZone);
  t = wall - offsetMs(t, timeZone);
  return t;
}

export function dayOfYear(t: number, timeZone: string, year = YEAR): number {
  const p = localParts(t, timeZone);
  return Math.round((Date.UTC(p.year, p.month, p.day) - Date.UTC(year, 0, 1)) / DAY_MS);
}

export function weekIndex(t: number, timeZone: string): number {
  const p = localParts(t, timeZone);
  if (p.year !== YEAR) return -1;
  return Math.floor((Date.UTC(p.year, p.month, p.day) - Date.UTC(YEAR, 0, 1)) / DAY_MS / 7);
}

export function currentWeekOf(now: number, timeZone: string): number {
  if (now < yearStart(timeZone)) return 0;
  if (now >= yearEnd(timeZone)) return WEEKS - 1;
  return weekIndex(now, timeZone);
}

export const yearStart = (timeZone: string) => zonedTime(YEAR, 0, 1, timeZone);
export const yearEnd = (timeZone: string) => zonedTime(YEAR + 1, 0, 1, timeZone);

export type Window = { from: number; to: number };

export function weekWindow(i: number, timeZone: string): Window {
  const from = zonedTime(YEAR, 0, 1 + 7 * i, timeZone);
  const to = i === WEEKS - 1 ? yearEnd(timeZone) : zonedTime(YEAR, 0, 8 + 7 * i, timeZone);
  return { from, to };
}

export function weekWindows(now: number, timeZone: string): Window[] {
  const out: Window[] = [];
  for (let i = 0; i < WEEKS; i++) {
    const w = weekWindow(i, timeZone);
    if (w.from >= now) break;
    out.push({ from: w.from, to: Math.min(w.to, now) });
  }
  return out;
}

export function monthWindows(now: number, timeZone: string): (Window & { month: number })[] {
  const out: (Window & { month: number })[] = [];
  for (let m = 0; m < 12; m++) {
    const from = zonedTime(YEAR, m, 1, timeZone);
    if (from >= now) break;
    out.push({ month: m, from, to: Math.min(zonedTime(YEAR, m + 1, 1, timeZone), now) });
  }
  return out;
}

export function roundPreservingSum(values: number[]): number[] {
  const floors = values.map(Math.floor);
  let rest = Math.round(values.reduce((a, b) => a + b, 0)) - floors.reduce((a, b) => a + b, 0);
  const order = values.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; rest > 0 && k < order.length; k++, rest--) floors[order[k][1]]++;
  return floors;
}

export function spreadMonths(monthCounts: number[], now: number, timeZone: string): number[] {
  const weeks = new Array<number>(WEEKS).fill(0);
  const today = currentDay(now, timeZone);
  for (let m = 0; m < 12; m++) {
    const count = monthCounts[m] ?? 0;
    if (!count) continue;
    const first = Math.round((Date.UTC(YEAR, m, 1) - Date.UTC(YEAR, 0, 1)) / DAY_MS);
    const last = Math.min(Math.round((Date.UTC(YEAR, m + 1, 1) - Date.UTC(YEAR, 0, 1)) / DAY_MS) - 1, today);
    if (last < first) continue;
    const perDay = count / (last - first + 1);
    for (let d = first; d <= last; d++) weeks[Math.floor(d / 7)] += perDay;
  }
  return roundPreservingSum(weeks);
}

function currentDay(now: number, timeZone: string): number {
  const d = dayOfYear(now, timeZone);
  return Math.max(-1, Math.min(d, 364));
}

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export type RawDeploy = { publish?: Publish; at: number; failed: boolean; project: string; title?: string | null };

export function recoveryMinutes(deploys: RawDeploy[]): number[] {
  const byProject = new Map<string, RawDeploy[]>();
  for (const d of deploys) {
    const list = byProject.get(d.project) ?? [];
    list.push(d);
    byProject.set(d.project, list);
  }
  const out: number[] = [];
  for (const list of byProject.values()) {
    list.sort((a, b) => a.at - b.at);
    for (let i = 0; i < list.length; i++) {
      if (!list[i].failed) continue;
      const next = list.slice(i + 1).find((d) => !d.failed && d.at > list[i].at);
      if (next) out.push((next.at - list[i].at) / 60_000);
    }
  }
  return out;
}

export function medianRecovery(deploys: RawDeploy[]): number | null {
  const m = median(recoveryMinutes(deploys));
  return m == null ? null : Math.round(m);
}

const STOP_WORDS = new Set(
  (
    "the and for with from into this that these those are was were been has have had not but you your " +
    "our its it's all any can will just more less now new old use using via when then than also only " +
    "merge merged pull request branch main master develop dev origin head " +
    "update updates updated fix fixes fixed add adds added remove removes removed change changes changed " +
    "chore feat feature refactor style docs test tests wip bump version release deploy deploys build " +
    "commit initial minor small some make makes made get set"
  ).split(" "),
);

export function wordsOf(title: string): string[] {
  return title
    .toLowerCase()
    .split(/[^a-z0-9-]+/)
    .map((w) => w.replace(/^-+|-+$/g, ""))
    .filter(
      (w) =>
        w.length >= 3 &&
        w.length <= 20 &&
        !/^[0-9-]+$/.test(w) &&
        !(w.length >= 7 && /^[0-9a-f]+$/.test(w)) &&
        !STOP_WORDS.has(w),
    );
}

export function topWords(titles: (string | null | undefined)[], limit = 12): string[] {
  const counts = new Map<string, number>();
  for (const t of titles) {
    if (!t) continue;
    for (const w of wordsOf(t)) counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  return [...counts]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, limit)
    .map(([w]) => w);
}

function argmax(values: number[]): number {
  let best = 0;
  for (let i = 1; i < values.length; i++) if (values[i] > values[best]) best = i;
  return best;
}

export function summarizeKept(deploys: RawDeploy[], now: number, timeZone: string): YearStats["kept"] {
  const sorted = [...deploys].sort((a, b) => b.at - a.at);
  const hours = new Array<number>(24).fill(0);
  const weekdays = new Array<number>(7).fill(0);
  const list: KeptDeploy[] = [];
  let failed = 0;
  for (const d of sorted) {
    const p = localParts(d.at, timeZone);
    hours[p.hour]++;
    weekdays[p.weekday]++;
    if (d.failed) failed++;
    if (list.length < 4000) list.push({ at: d.at, failed: d.failed, hour: p.hour, weekday: p.weekday });
  }
  const oldest = sorted.length ? sorted[sorted.length - 1].at : null;
  return {
    publishes: sorted.flatMap((d) => !d.failed && d.publish ? [d.publish] : []),
    count: sorted.length,
    oldestAt: oldest,
    days: oldest == null ? 0 : Math.max(1, Math.ceil((now - oldest) / DAY_MS)),
    hours,
    weekdays,
    peakHour: argmax(hours),
    peakWeekday: argmax(weekdays),
    failed,
    medianRecoveryMin: medianRecovery(deploys),
    deploys: list,
  };
}

export function quietStretch(weeks: number[], currentWeek: number): { length: number; start: number } {
  let best = { length: 0, start: 0 };
  let start = -1;
  for (let i = 0; i <= currentWeek && i < weeks.length; i++) {
    if (weeks[i] === 0) {
      if (start < 0) start = i;
      const length = i - start + 1;
      if (length > best.length) best = { length, start };
    } else start = -1;
  }
  return best;
}

export function weekStats(weeks: number[], currentWeek: number) {
  const index = argmax(weeks);
  return {
    brightestWeek: { index, count: weeks[index] ?? 0 },
    quietStretch: quietStretch(weeks, currentWeek),
    activeWeeks: weeks.slice(0, currentWeek + 1).filter((w) => w > 0).length,
  };
}

export function num(v: unknown): number {
  const n = typeof v === "string" ? parseFloat(v) : Number(v);
  return Number.isFinite(n) ? n : 0;
}
