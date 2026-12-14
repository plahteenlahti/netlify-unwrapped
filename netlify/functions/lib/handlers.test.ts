import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Context } from "@netlify/functions";
import type { LegendResponse, SharedSky } from "../../../src/shared/api";
import { goodRequest } from "./fixtures";

const state = vi.hoisted(() => ({
  queries: [] as { text: string; values: unknown[] }[],
  rows: new Map<string, Record<string, unknown>>(),
  budget: 0,
  ai: null as string | null,
}));

vi.mock("@netlify/database", () => ({
  getDatabase: () => ({
    sql: (strings: TemplateStringsArray, ...values: unknown[]) => {
      const text = strings.join("?").replace(/\s+/g, " ").trim();
      state.queries.push({ text, values });
      if (text.startsWith("INSERT INTO legend_budget")) return Promise.resolve([{ calls: ++state.budget }]);
      if (text.startsWith("INSERT INTO skies")) {
        const hash = values[12] as string;
        if ([...state.rows.values()].some((r) => r.token_hash === hash)) return Promise.resolve([]);
        state.rows.set(values[0] as string, {
          id: values[0], created_at: new Date("2026-12-14T00:00:00Z"), name: values[1], legend: values[2],
          first_name: values[3], sparks: values[4], fallen: values[5], projects: values[6], build_minutes: values[7],
          peak_hour: values[8], weeks: values[9], hours: values[10], poster: values[11], has_poster: values[11] != null,
          token_hash: hash,
        });
        return Promise.resolve([{ id: values[0] }]);
      }
      if (text.startsWith("SELECT id FROM skies WHERE token_hash")) {
        return Promise.resolve([...state.rows.values()].filter((r) => r.token_hash === values[0]).map((r) => ({ id: r.id })));
      }
      if (text.includes("encode(poster")) {
        const r = state.rows.get(values[0] as string);
        return Promise.resolve(r ? [{ b64: r.poster ?? null }] : []);
      }
      if (text.includes("FROM skies WHERE id")) {
        const r = state.rows.get(values[0] as string);
        return Promise.resolve(r ? [r] : []);
      }
      return Promise.resolve([]);
    },
  }),
}));

vi.mock("@netlify/functions", () => ({ purgeCache: vi.fn(async () => {}) }));

vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = {
      create: async () => {
        if (!state.ai) throw new Error("no gateway");
        return { content: [{ type: "text", text: state.ai }] };
      },
    };
  },
}));

const { default: legend } = await import("../legend.mts");
const { default: skies } = await import("../skies.mts");

const ctx = (params: Record<string, string> = {}) => ({ params }) as unknown as Context;
const post = (url: string, body: unknown) =>
  new Request(url, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) });

beforeEach(() => {
  state.queries = [];
  state.ai = null;
  process.env.ANTHROPIC_API_KEY = "test";
});

describe("POST /api/legend", () => {
  it("rejects bad input", async () => {
    expect((await legend(post("http://x/api/legend", "{"), ctx())).status).toBe(400);
    expect((await legend(post("http://x/api/legend", { ...goodRequest(), peakHour: 99 }), ctx())).status).toBe(400);
  });

  it("falls back to the template when the AI call fails", async () => {
    const res = await legend(post("http://x/api/legend", goodRequest()), ctx());
    const body = (await res.json()) as LegendResponse;
    expect(res.status).toBe(200);
    expect(body.source).toBe("template");
    expect(body.token).toMatch(/^[\w-]+\.[\w-]+$/);
  });

  it("uses the AI legend when valid", async () => {
    state.ai = JSON.stringify({
      name: "The Night Fox",
      legend: "Your tail swept 1,234 sparks.",
      captions: { sparks: "1,234 sparks.", year: "40 weeks of fire.", hour: "Thursdays at 23:00.", embers: "7 fell." },
      wordLine: "fix, fix, fix.",
    });
    const body = (await (await legend(post("http://x/api/legend", goodRequest()), ctx())).json()) as LegendResponse;
    expect(body.source).toBe("ai");
    expect(body.legend.name).toBe("The Night Fox");
  });

  it("uses the template when the daily budget is spent", async () => {
    state.budget = 10_000;
    state.ai = JSON.stringify({ name: "The Night Fox" });
    const body = (await (await legend(post("http://x/api/legend", goodRequest()), ctx())).json()) as LegendResponse;
    expect(body.source).toBe("template");
    state.budget = 0;
  });
});

describe("/api/skies", () => {
  const poster = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(100)]).toString("base64");

  it("shares once per token, then serves the sky and poster", async () => {
    const { token } = (await (await legend(post("http://x/api/legend", goodRequest()), ctx())).json()) as LegendResponse;

    expect((await skies(post("http://x/api/skies", { token: "a.b" }), ctx())).status).toBe(400);
    expect((await skies(post("http://x/api/skies", { token, firstName: "<b>" }), ctx())).status).toBe(400);

    const first = await skies(post("http://x/api/skies", { token, firstName: " Perttu ", poster }), ctx());
    expect(first.status).toBe(201);
    const { id } = (await first.json()) as { id: string };
    expect(id).toMatch(/^[0-9A-Za-z]{10}$/);

    const again = await skies(post("http://x/api/skies", { token }), ctx());
    expect(again.status).toBe(200);
    expect(((await again.json()) as { id: string }).id).toBe(id);

    const sky = await skies(new Request(`http://x/api/skies/${id}`), ctx({ id }));
    expect(sky.status).toBe(200);
    expect(sky.headers.get("netlify-cdn-cache-control")).toContain("s-maxage=86400");
    const s = (await sky.json()) as SharedSky;
    expect(s).toMatchObject({ id, firstName: "Perttu", sparks: 1234, fallen: 7, hasPoster: true });
    expect(s.weeks).toHaveLength(53);

    const img = await skies(new Request(`http://x/api/skies/${id}/poster.jpg`), ctx({ id }));
    expect(img.headers.get("content-type")).toBe("image/jpeg");
    expect(Buffer.from(await img.arrayBuffer()).toString("base64")).toBe(poster);
  });

  it("returns 404 for unknown or malformed ids", async () => {
    expect((await skies(new Request("http://x/api/skies/AAAAAAAAAA"), ctx({ id: "AAAAAAAAAA" }))).status).toBe(404);
    expect((await skies(new Request("http://x/api/skies/x'"), ctx({ id: "x'" }))).status).toBe(404);
  });

  it("serves the gallery with CDN cache tags", async () => {
    const res = await skies(new Request("http://x/api/skies"), ctx());
    expect(res.status).toBe(200);
    expect(res.headers.get("netlify-cache-tag")).toBe("skies");
    const g = (await res.json()) as { weeks: number[] };
    expect(g.weeks).toHaveLength(53);
  });
});
