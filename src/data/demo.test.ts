import { fetchLegend } from "../story/request";
import { compareReplays } from "./replay";
import { describe, expect, it } from "vitest";
import { demoYear } from "./demo";

const NOW = new Date("2026-12-14T12:00:00Z");

describe("demoYear", () => {
  it("is deterministic", () => {
    expect(demoYear(2026, NOW)).toEqual(demoYear(2026, NOW));
    expect(demoYear(7, NOW).weeks).not.toEqual(demoYear(2026, NOW).weeks);
  });

  it("adds up", () => {
    const y = demoYear(2026, NOW);
    expect(y.weeks).toHaveLength(53);
    expect(y.weeks.reduce((a, b) => a + b, 0)).toBe(y.totals.builds);
    expect(y.topProjects.reduce((a, p) => a + p.builds, 0)).toBeLessThanOrEqual(y.totals.builds);
    expect(y.weeks.slice(y.currentWeek + 1).every((w) => w === 0)).toBe(true);
    expect(y.kept.hours.reduce((a, b) => a + b, 0)).toBe(y.kept.count);
    expect(y.kept.weekdays.reduce((a, b) => a + b, 0)).toBe(y.kept.count);
    expect(y.kept.deploys.filter((d) => d.failed)).toHaveLength(y.kept.failed);
  });

  it("looks like a real year", () => {
    const y = demoYear(2026, NOW);
    expect(y.source).toBe("demo");
    expect(y.firstName).toBe("Aino");
    expect(y.teamName).toBe("Northwind Studio");
    expect(y.totals.builds).toBeGreaterThan(1100);
    expect(y.totals.builds).toBeLessThan(1400);
    expect(y.totals.buildMinutes).toBeGreaterThan(2500);
    expect(y.totals.buildMinutes).toBeLessThan(3300);
    expect(y.totals.projects).toBe(14);
    expect(y.totals.projectsStarted).toBe(4);
    expect(y.brightestWeek.index).toBeGreaterThanOrEqual(14);
    expect(y.weeks.slice(25, 28).every((w) => w <= 1)).toBe(true);
    expect(y.kept.peakHour).toBe(22);
    expect([1, 2, 3]).toContain(y.kept.peakWeekday);
    expect(y.kept.count).toBeGreaterThanOrEqual(150);
    expect(y.kept.count).toBeLessThanOrEqual(250);
    expect(y.kept.failed / y.kept.count).toBeGreaterThan(0.06);
    expect(y.kept.failed / y.kept.count).toBeLessThan(0.16);
    expect(y.kept.medianRecoveryMin).toBeGreaterThanOrEqual(10);
    expect(y.kept.medianRecoveryMin).toBeLessThanOrEqual(18);
    expect(y.topProjects.map((p) => p.name)).toContain("aurora-docs");
    expect(y.topWords).toHaveLength(12);
  });
});

it("serves the cached demo advice for the winning replay without a network request", async () => {
  const stats = demoYear();
  const best = compareReplays(stats.kept.publishes).best!;
  const response = await fetchLegend(stats, null);
  expect(response?.replayAdvice).toMatchObject({ minutes: best.minutes, avoided: best.avoided });
  expect(response?.token).toBe("");
});
