import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Context } from "@netlify/functions";
import type { LegendResponse, SharedSky } from "../../../src/shared/api";
import { goodRequest } from "./fixtures";

const state = vi.hoisted(() => ({
  queries: [] as { text: string; values: unknown[] }[],
  rows: new Map<string, Record<string, unknown>>(),
  budget: 0,
  claims: new Map<string,{fingerprint:unknown,result?:unknown}>(),
  calls: 0,
  ai: null as string | null,
}));

vi.mock("@netlify/database", () => ({
  getDatabase: () => ({
    sql: (strings: TemplateStringsArray, ...values: unknown[]) => {
      const text = strings.join("?").replace(/\s+/g, " ").trim();
      state.queries.push({ text, values });
      if (text.startsWith("INSERT INTO daily_analysis")) {
        const key = String(values[0]);
        if (state.claims.has(key)) return Promise.resolve([]);
        state.claims.set(key,{fingerprint:values[2]});
        return Promise.resolve([{day:values[1]}]);
      }
      if (text.startsWith("SELECT result FROM daily_analysis")) {
        const entry = state.claims.get(String(values[0]));
        return Promise.resolve(entry?.fingerprint === values[2] ? [entry] : []);
      }
      if (text.startsWith("UPDATE daily_analysis")) {
        state.claims.get(String(values[1]))!.result = JSON.parse(String(values[0]));
        return Promise.resolve([]);
      }
      if (text.startsWith("INSERT INTO legend_budget")) return Promise.resolve([{ calls: ++state.budget }]);
      if (text.startsWith("DELETE FROM skies WHERE owner_hash")) {
        const deleted = [...state.rows.values()].filter(row => row.owner_hash === values[0]);
        for (const row of deleted) state.rows.delete(String(row.id));
        return Promise.resolve(deleted);
      }
      if (text.startsWith("INSERT INTO skies")) {
        const hash = values[12] as string;
        if ([...state.rows.values()].some((r) => r.token_hash === hash)) return Promise.resolve([]);
        state.rows.set(values[0] as string, {
          id: values[0], created_at: new Date("2026-12-14T00:00:00Z"), name: values[1], legend: values[2],
          first_name: values[3], sparks: values[4], fallen: values[5], projects: values[6], build_minutes: values[7],
          peak_hour: values[8], weeks: values[9], hours: values[10], poster: values[11], has_poster: values[11] != null,
          token_hash: hash, owner_hash: values[13],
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
        state.calls++;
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
  new Request(url, { method: "POST", headers:{authorization:"Bearer test","x-unwrapped-team":"north"}, body: typeof body === "string" ? body : JSON.stringify(body) });

afterEach(() => vi.unstubAllGlobals());

beforeEach(() => {
  state.rows.clear();
  state.claims.clear();
  state.calls = state.budget = 0;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {

    const auth = new Headers(init.headers).get("authorization");
    if (auth === "Bearer bad") return new Response(null, {status:401});
    if (url.endsWith("/accounts")) return Response.json([{id:"team1",slug:"north"},{id:"team2",slug:"south"}]);
    expect(url).toBe("https://api.netlify.com/api/v1/user");
    return Response.json({id: auth === "Bearer other" ? "second" : "first"});
  });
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
      name: "Your Netlify year",
      legend: "You ran 1,234 builds.",
      captions: { sparks: "1,234 sparks.", year: "40 weeks of fire.", hour: "Thursdays at 23:00.", embers: "7 fell." },
      wordLine: "fix, fix, fix.",
    });
    const body = (await (await legend(post("http://x/api/legend", goodRequest()), ctx())).json()) as LegendResponse;
    expect(body.source).toBe("ai");
    expect(body.legend.name).toBe("Your Netlify year");
  });

  it("uses advice only for the largest saving and shortest tied window", async () => {
    const replay = [15, 30, 60].map(minutes => ({ minutes, publishes: 10, avoided: minutes === 15 ? 2 : 5, groups: 2 }));
    const request = { ...goodRequest(), replay };
    const action = "Check which changes belong on the same pull request before merging.";
    for (const [minutes, avoided, expected] of [[15, 2, false], [30, 5, true], [60, 5, false]] as const) {
      state.claims.clear();
      state.ai = JSON.stringify({ name: "The Winter Fox", replayAdvice: { minutes, avoided, action } });
      const response = await legend(post("http://x/api/legend", request), ctx());
      const body = await response.json() as LegendResponse;
      expect(body.replayAdvice).toEqual(expected ? { minutes, avoided, action } : undefined);
      const signedData = Buffer.from(body.token.split(".")[0], "base64url").toString();
      expect(signedData).not.toContain("replayAdvice");
    }
    const invalid = { ...request, replay: [{ ...replay[0], project: "private-name" }] };
    expect((await legend(post("http://x/api/legend", invalid), ctx())).status).toBe(400);
  });

  it("shares one daily call across members, concurrent requests and changed stats", async () => {
    state.ai = JSON.stringify({name:"Your Netlify year", legend:"You ran 1,234 builds."});
    const call = async (slug:string, user:string, builds = 1234) => {
      const request = post("http://x/api/legend",{...goodRequest(), builds});
      request.headers.set("x-unwrapped-team",slug);
      request.headers.set("authorization",user);
      return (await legend(request,ctx())).json();
    };
    await call("north","");
    await call("north","Bearer bad");
    await call("unknown","Bearer test");
    expect(state.calls).toBe(0);
    await Promise.all([call("north","Bearer test"),call("north","Bearer other")]);
    expect((await call("north","Bearer other")).source).toBe("ai");
    expect((await call("north","Bearer test",22)).source).toBe("template");
    expect(state.calls).toBe(1);
    await call("south","Bearer test");
    expect(state.calls).toBe(2);
  });

  it("uses the template when the daily budget is spent", async () => {
    state.budget = 10_000;
    state.ai = JSON.stringify({ name: "Your Netlify year" });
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
    expect(sky.headers.get("cache-control")).toBe("no-store");
    const s = (await sky.json()) as SharedSky;
    expect(s).toMatchObject({ id, firstName: "Perttu", sparks: 1234, fallen: 7, hasPoster: true });
    expect(s.weeks).toHaveLength(53);

    const img = await skies(new Request(`http://x/api/skies/${id}/poster.jpg`), ctx({ id }));
    expect(img.headers.get("content-type")).toBe("image/jpeg");
    expect(Buffer.from(await img.arrayBuffer()).toString("base64")).toBe(poster);
    const head = await skies(new Request(`http://x/api/skies/${id}/poster.jpg`, { method: "HEAD" }), ctx({ id }));
    expect(head.headers.get("content-type")).toBe("image/jpeg");
    expect(Number(head.headers.get("content-length"))).toBe(Buffer.from(poster, "base64").length);
    expect(await head.text()).toBe("");
  });

  it("deletes only the signed-in account’s recaps, even after signing in again", async () => {
    const { token } = await (await legend(post("http://x/api/legend", goodRequest()), ctx())).json();
    const url = "http://x/api/skies";
    const remove = (auth: string) => skies(new Request(url, {method:"DELETE", headers:{authorization:auth}}), ctx());
    const mine = await (await skies(post(url, {token, poster}), ctx())).json();
    const second = post(url, {token, poster});
    second.headers.set("authorization", "Bearer other");
    const theirs = await (await skies(second, ctx())).json();
    expect(state.rows.size).toBe(2);
    expect((await remove("")).status).toBe(401);
    expect((await remove("Bearer bad")).status).toBe(401);
    expect((await (await remove("Bearer refreshed")).json()).deleted).toBe(1);
    expect((await (await remove("Bearer refreshed")).json()).deleted).toBe(0);
    expect(state.rows.has(theirs.id)).toBe(true);
    for(const suffix of ["", "/poster.jpg"]) {
      expect((await skies(new Request(url+"/"+mine.id+suffix), ctx({id:mine.id}))).status).toBe(404);
    }
  });

  it("returns 404 for unknown or malformed ids", async () => {
    expect((await skies(new Request("http://x/api/skies/AAAAAAAAAA"), ctx({ id: "AAAAAAAAAA" }))).status).toBe(404);
    expect((await skies(new Request("http://x/api/skies/x'"), ctx({ id: "x'" }))).status).toBe(404);
  });

  it("keeps deleted entries out of gallery caches", async () => {
    const res = await skies(new Request("http://x/api/skies"), ctx());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const g = (await res.json()) as { weeks: number[] };
    expect(g.weeks).toHaveLength(53);
  });
});
