import { afterEach, describe, expect, it, vi } from "vitest";
import {
  medianRecovery,
  monthWindows,
  quietStretch,
  spreadMonths,
  summarizeKept,
  topWords,
  weekIndex,
  weekWindow,
  weekWindows,
  wordsOf,
} from "./aggregate";
import { collectYear } from "./collect";
import { AuthError } from "./netlify";

const HEL = "Europe/Helsinki";
const LA = "America/Los_Angeles";
const at = (iso: string) => Date.parse(iso);

describe("weekIndex", () => {
  it("starts the year at local midnight", () => {
    expect(weekIndex(at("2025-12-31T21:59:59Z"), HEL)).toBe(-1);
    expect(weekIndex(at("2025-12-31T22:00:00Z"), HEL)).toBe(0);
    expect(weekIndex(at("2026-01-01T07:59:59Z"), LA)).toBe(-1);
    expect(weekIndex(at("2026-01-01T08:00:00Z"), LA)).toBe(0);
  });

  it("ends the year at local midnight", () => {
    expect(weekIndex(at("2026-12-31T21:59:59Z"), HEL)).toBe(52);
    expect(weekIndex(at("2026-12-31T22:00:00Z"), HEL)).toBe(-1);
    expect(weekIndex(at("2027-01-01T07:59:59Z"), LA)).toBe(52);
  });

  it("keeps week edges at local midnight across DST", () => {
    expect(weekIndex(at("2026-03-12T06:59:59Z"), LA)).toBe(9);
    expect(weekIndex(at("2026-03-12T07:00:00Z"), LA)).toBe(10);
    expect(weekIndex(at("2026-04-01T20:59:59Z"), HEL)).toBe(12);
    expect(weekIndex(at("2026-04-01T21:00:00Z"), HEL)).toBe(13);
    expect(weekIndex(at("2026-11-04T07:59:59Z"), LA)).toBe(43);
    expect(weekIndex(at("2026-11-05T07:59:59Z"), LA)).toBe(43);
    expect(weekIndex(at("2026-11-05T08:00:00Z"), LA)).toBe(44);
  });
});

describe("windows", () => {
  it("builds week windows in local time", () => {
    expect(weekWindow(0, HEL).from).toBe(at("2025-12-31T22:00:00Z"));
    expect(weekWindow(10, LA)).toEqual({ from: at("2026-03-12T07:00:00Z"), to: at("2026-03-19T07:00:00Z") });
    expect(weekWindow(52, HEL)).toEqual({ from: at("2026-12-30T22:00:00Z"), to: at("2026-12-31T22:00:00Z") });
  });

  it("skips windows after now and caps the last one", () => {
    const now = at("2026-03-15T12:00:00Z");
    const weeks = weekWindows(now, HEL);
    expect(weeks).toHaveLength(11);
    expect(weeks[10].to).toBe(now);
    const months = monthWindows(now, HEL);
    expect(months.map((m) => m.month)).toEqual([0, 1, 2]);
    expect(months[1]).toMatchObject({ from: at("2026-01-31T22:00:00Z"), to: at("2026-02-28T22:00:00Z") });
    expect(months[2].to).toBe(now);
  });

  it("spreads months over weeks and keeps the sum", () => {
    const counts = [31, 28, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    const weeks = spreadMonths(counts, at("2026-03-10T12:00:00Z"), HEL);
    expect(weeks.reduce((a, b) => a + b, 0)).toBe(69);
    expect(weeks[0]).toBe(7);
    expect(weeks.slice(10).every((w) => w === 0)).toBe(true);
  });
});

describe("kept deploys", () => {
  const m = 60_000;
  const deploys = [
    { at: 0, failed: true, project: "a" },
    { at: 10 * m, failed: true, project: "a" },
    { at: 20 * m, failed: false, project: "a" },
    { at: 5 * m, failed: false, project: "b" },
    { at: 30 * m, failed: true, project: "b" },
    { at: 60 * m, failed: false, project: "b" },
    { at: 100 * m, failed: true, project: "c" },
  ];

  it("takes the median minutes to the next ready deploy of the same project", () => {
    expect(medianRecovery(deploys)).toBe(20);
    expect(medianRecovery([])).toBeNull();
  });

  it("summarizes hours, weekdays and failures in the viewer's zone", () => {
    const k = summarizeKept(
      [
        { at: at("2026-06-01T19:30:00Z"), failed: false, project: "a" },
        { at: at("2026-06-01T19:45:00Z"), failed: true, project: "a" },
        { at: at("2026-06-03T08:00:00Z"), failed: false, project: "a" },
      ],
      at("2026-06-10T19:30:00Z"),
      HEL,
    );
    expect(k.hours[22]).toBe(2);
    expect(k.peakHour).toBe(22);
    expect(k.weekdays[0]).toBe(2);
    expect(k.peakWeekday).toBe(0);
    expect(k.failed).toBe(1);
    expect(k.days).toBe(9);
    expect(k.deploys[0].at).toBe(at("2026-06-03T08:00:00Z"));
  });
});

describe("words", () => {
  it("drops stop words, short words, numbers and hashes", () => {
    expect(wordsOf("Merge pull request #42 from fox/checkout-flow")).toEqual(["fox", "checkout-flow"]);
    expect(wordsOf("fix: Pricing page 2026 a1b2c3d4e5 deadbeef ok")).toEqual(["pricing", "page"]);
  });

  it("ranks the top words", () => {
    const titles = ["Checkout hero", "checkout pricing", null, "hero checkout", "i18n"];
    expect(topWords(titles, 3)).toEqual(["checkout", "hero", "i18n"]);
  });
});

describe("quietStretch", () => {
  it("finds the longest zero run up to the current week", () => {
    const weeks = [1, 0, 0, 3, 0, 0, 0, 2, 0, 0, 0, 0, 0];
    expect(quietStretch(weeks, 9)).toEqual({ length: 3, start: 4 });
    expect(quietStretch(weeks, 12)).toEqual({ length: 5, start: 8 });
    expect(quietStretch([1, 2], 1)).toEqual({ length: 0, start: 0 });
  });
});

type Route = (url: URL) => { status?: number; body?: unknown };

function mockFetch(route: Route) {
  const fn = vi.fn(async (input: string | URL, _init?: RequestInit) => {
    const url = new URL(String(input));
    const { status = 200, body = null } = route(url);
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

const NOW = new Date("2026-03-15T12:00:00Z");
const sites = [
  { id: "s1", name: "aurora", account_slug: "fox", created_at: "2026-02-01T10:00:00Z", updated_at: "2026-03-10T10:00:00Z" },
  { id: "s2", name: "fell", account_slug: "fox", created_at: "2024-02-01T10:00:00Z", updated_at: "2026-03-01T10:00:00Z" },
  { id: "s3", name: "other", account_slug: "else", created_at: "2026-02-01T10:00:00Z" },
];
const deploys = [
  { created_at: "2026-03-14T20:20:00Z", state: "ready", title: "Checkout polish" },
  { created_at: "2026-03-14T20:00:00Z", state: "error", title: "Checkout hero" },
  { created_at: "2026-03-13T10:00:00Z", state: "error", error_message: "Build was canceled", title: "x" },
  { created_at: "2026-03-12T10:00:00Z", state: "ready", title: "pricing table", deploy_time: 120 },
  { created_at: "2025-12-12T10:00:00Z", state: "ready", title: "old" },
];

function baseRoute(perSite: (url: URL) => { status?: number; body?: unknown }): Route {
  return (url) => {
    const p = url.pathname.replace("/api/v1", "");
    if (p === "/user") return { body: { full_name: "Aino Virtanen" } };
    if (p === "/accounts") return { body: [{ slug: "fox", name: "Fox Team" }] };
    if (p === "/sites") return { body: url.searchParams.get("page") === "1" ? sites : [] };
    if (p === "/fox/builds/per_site") return perSite(url);
    if (p === "/sites/s1/deploys") return { body: url.searchParams.get("page") === "1" ? deploys : [] };
    if (p === "/sites/s2/deploys") return { body: [] };
    return { status: 404 };
  };
}

describe("collectYear", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("asks for a team when there are several", async () => {
    mockFetch((url) => {
      const p = url.pathname.replace("/api/v1", "");
      if (p === "/user") return { body: { full_name: "Aino" } };
      if (p === "/accounts") return { body: [{ slug: "a", name: "A" }, { slug: "b", name: "B" }] };
      return { status: 404 };
    });
    expect(await collectYear("t", { now: NOW, timeZone: HEL })).toEqual({
      needTeam: [{ slug: "a", name: "A" }, { slug: "b", name: "B" }],
    });
  });

  it("reads per_site counts weekly", async () => {
    const fetch = mockFetch(
      baseRoute(() => ({
        body: { data: [{ site_id: "s1", site_name: "aurora", builds_count: "3", minutes: "4.5" }, { site_id: "s2", site_name: "fell", builds_count: 1, minutes: 1 }] },
      })),
    );
    const progress: string[] = [];
    const stats = await collectYear("secret", { now: NOW, timeZone: HEL, onProgress: (p) => progress.push(p.label) });
    if ("needTeam" in stats) throw new Error("unexpected");
    expect(fetch.mock.calls[0][1]?.headers).toMatchObject({ Authorization: "Bearer secret" });
    expect(stats.firstName).toBe("Aino");
    expect(stats.teamName).toBe("Fox Team");
    expect(stats.weekBasis).toBe("weekly");
    expect(stats.totals).toEqual({ builds: 12, buildMinutes: 17, projects: 2, projectsWithBuilds: 2, projectsStarted: 1 });
    expect(stats.weeks.slice(0, 11)).toEqual(new Array(11).fill(4));
    expect(stats.weeks.slice(11).every((w) => w === 0)).toBe(true);
    expect(stats.currentWeek).toBe(10);
    expect(stats.topProjects[0]).toEqual({ name: "aurora", builds: 9, minutes: 14 });
    expect(stats.kept.count).toBe(3);
    expect(stats.kept.failed).toBe(1);
    expect(stats.kept.medianRecoveryMin).toBe(20);
    expect(stats.topWords[0]).toBe("checkout");
    expect(progress).toContain("Reading week 11 of 53");
  });

  it("falls back to kept deploys when per_site fails", async () => {
    mockFetch(baseRoute(() => ({ status: 404 })));
    const stats = await collectYear("t", { now: NOW, timeZone: HEL });
    if ("needTeam" in stats) throw new Error("unexpected");
    expect(stats.weekBasis).toBe("deploys");
    expect(stats.totals.builds).toBe(3);
    expect(stats.totals.buildMinutes).toBe(2);
    expect(stats.weeks.reduce((a, b) => a + b, 0)).toBe(3);
    expect(stats.topProjects).toEqual([{ name: "aurora", builds: 3, minutes: 2 }]);
    expect(stats.notes.some((n) => n.includes("deploys it still keeps"))).toBe(true);
  });

  it("throws AuthError on 401", async () => {
    mockFetch(() => ({ status: 401 }));
    await expect(collectYear("t", { now: NOW, timeZone: HEL })).rejects.toBeInstanceOf(AuthError);
  });
});
