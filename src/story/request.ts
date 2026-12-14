import type { YearStats } from "../data/types";
import type { Legend, LegendRequest, LegendResponse } from "../shared/api";
import { templateLegend } from "../shared/legend-template";

const int = (n: number) => Math.max(0, Math.round(n || 0));

export function toLegendRequest(s: YearStats): LegendRequest {
  return {
    builds: int(s.totals.builds),
    buildMinutes: int(s.totals.buildMinutes),
    projects: int(s.totals.projectsWithBuilds || s.totals.projects),
    projectsStarted: int(s.totals.projectsStarted),
    activeWeeks: int(s.activeWeeks),
    brightestWeek: int(s.brightestWeek.index),
    quietStretch: int(s.quietStretch.length),
    weeks: s.weeks.slice(0, 53).map(int),
    hours: s.kept.hours.slice(0, 24).map(int),
    weekdays: s.kept.weekdays.slice(0, 7).map(int),
    peakHour: int(s.kept.peakHour),
    peakWeekday: int(s.kept.peakWeekday),
    keptCount: int(s.kept.count),
    keptDays: int(s.kept.days),
    failed: int(s.kept.failed),
    medianRecoveryMin: s.kept.medianRecoveryMin == null ? null : int(s.kept.medianRecoveryMin),
    topWords: s.topWords.filter((w) => /^[a-z0-9-]{2,20}$/.test(w)).slice(0, 12),
  };
}

export const localLegend = (s: YearStats): Legend => templateLegend(toLegendRequest(s));

export async function fetchLegend(s: YearStats, signal?: AbortSignal): Promise<LegendResponse | null> {
  try {
    const res = await fetch("/api/legend", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(toLegendRequest(s)),
      signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as LegendResponse;
  } catch {
    return null;
  }
}
