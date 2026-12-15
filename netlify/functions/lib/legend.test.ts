import { describe, expect, it } from "vitest";
import { LIMITS, templateLegend } from "../../../src/shared/legend-template";
import type { Legend } from "../../../src/shared/api";
import { goodRequest } from "./fixtures";
import { extractJson, mergeLegend, userMessage } from "./legend-ai";

const withinLimits = (l: Legend) => {
  const words = l.name.split(" ").length;
  expect(words).toBeGreaterThanOrEqual(2);
  expect(words).toBeLessThanOrEqual(5);
  expect(l.name.length).toBeLessThanOrEqual(LIMITS.nameChars);
  expect(l.legend.length).toBeLessThanOrEqual(LIMITS.legend);
  for (const c of Object.values(l.captions)) expect(c.length).toBeLessThanOrEqual(LIMITS.caption);
  expect(l.wordLine.length).toBeLessThanOrEqual(LIMITS.wordLine);
};

describe("templateLegend", () => {
  it("respects limits for many inputs", () => {
    for (let h = 0; h < 24; h++) {
      for (const w of [0, 10, 25, 40, 52]) {
        const big = { ...goodRequest(), peakHour: h, brightestWeek: w, builds: 9_999_999, buildMinutes: 9_999_999, projects: 99_999 };
        withinLimits(templateLegend(big));
        withinLimits(templateLegend({ ...big, builds: 0, keptCount: 0, topWords: [] }));
        withinLimits(templateLegend({ ...big, failed: 0, medianRecoveryMin: null }));
      }
    }
  });

  it("uses the source measurement in the summary", () => {
    expect(templateLegend(goodRequest()).legend).toContain("1,234 builds");
    expect(templateLegend({ ...goodRequest(), weekBasis: "deploys" }).legend).toContain("1,234 recent deploys");
  });

  it("keeps commit words out of public fields", () => {
    const l = templateLegend(goodRequest());
    const pub = [l.name, l.legend, ...Object.values(l.captions)].join(" ");
    expect(pub).not.toMatch(/\bfix\b|readme/);
    expect(l.wordLine).toContain("fix");
  });
});

describe("AI legend parsing", () => {
  const ai = {
    name: "Your Netlify year",
    legend: "You ran 1,234 builds across 12 projects.",
    captions: {
      sparks: "1,234 builds this year.",
      year: "You built in 40 weeks and rested 4 at most.",
      hour: "Thursdays around 23:00 were yours.",
      embers: "7 deploys failed.",
    },
    wordLine: "You typed fix more than anything. Bold.",
  };

  it("strips fences and accepts valid output", () => {
    const raw = extractJson("```json\n" + JSON.stringify(ai) + "\n```");
    const { legend, usedAi } = mergeLegend(raw, goodRequest());
    expect(usedAi).toBe(true);
    expect(legend).toEqual(ai);
  });

  it("replaces fields with invented numbers, commit words or bad lengths", () => {
    const t = templateLegend(goodRequest());
    const { legend } = mergeLegend(
      {
        ...ai,
        name: "Fox",
        legend: "You shipped 4,000 builds.",
        captions: { ...ai.captions, sparks: "You loved to fix things.", year: "x".repeat(200) },
      },
      goodRequest(),
    );
    expect(legend.name).toBe(t.name);
    expect(legend.legend).toBe(t.legend);
    expect(legend.captions.sparks).toBe(t.captions.sparks);
    expect(legend.captions.year).toBe(t.captions.year);
    expect(legend.captions.hour).toBe(ai.captions.hour);
  });

  it("falls back on garbage", () => {
    expect(extractJson("no json here")).toBeNull();
    expect(mergeLegend(null, goodRequest()).usedAi).toBe(false);
  });

  it("keeps commit words out of the model request", () => {
    const m = userMessage(goodRequest());
    expect(m).not.toContain('"fix"');
    expect(m).not.toContain("readme");
  });
});
