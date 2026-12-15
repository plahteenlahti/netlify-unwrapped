import Anthropic from "@anthropic-ai/sdk";
import type { Config, Context } from "@netlify/functions";
import type { LegendRequest, LegendResponse, SkyPayload } from "../../src/shared/api";
import { templateLegend } from "../../src/shared/legend-template";
import { sql } from "./lib/db";
import { SYSTEM_PROMPT, checkedReplayAdvice, extractJson, mergeLegend, userMessage } from "./lib/legend-ai";
import { signPayload, signingSecret } from "./lib/sign";
import { validateLegendRequest } from "./lib/validate";

const MAX_BODY = 16 * 1024;
const TIMEOUT_MS = 8000;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

async function withinBudget(): Promise<boolean> {
  const db = sql();
  if (!db) return true;
  const cap = Number(process.env.LEGEND_DAILY_CAP) || 500;
  try {
    const rows = await db<{ calls: number }>`
      INSERT INTO legend_budget (day, calls) VALUES (current_date, 1)
      ON CONFLICT (day) DO UPDATE SET calls = legend_budget.calls + 1
      RETURNING calls`;
    return Number(rows[0]?.calls ?? 0) <= cap;
  } catch (e) {
    console.warn("legend budget check failed:", (e as Error).message);
    return true;
  }
}

async function aiLegend(req: LegendRequest) {
  try {
    const client = new Anthropic({ timeout: TIMEOUT_MS, maxRetries: 0 });
    const msg = await client.messages.create(
      {
        model: process.env.LEGEND_MODEL || "claude-haiku-5-5",
        max_tokens: 1200,
        thinking: { type: "disabled" },
        system: req.replay?.length ? SYSTEM_PROMPT + `
The JSON object must also include "replayAdvice": {"minutes": integer, "avoided": integer, "action": string}.
The release replay compares the leading project in each window. Use highestSavingAtShortestDelay for your recommendation. Copy its minutes and avoided as integers.
Write action in under 30 words. Recommend a specific experiment for a single burst or for a recurring pattern, depending on groups. Use a concrete check such as comparing pull requests for a shared feature or ticket before merging. Only group related, nonurgent work. Never suggest waiting for a timer. The UI supplies the figures. Use no numbers in action. Avoid assumptions about commits or CI settings.` : SYSTEM_PROMPT,
        messages: [{ role: "user", content: userMessage(req) }],
      },
      { signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    const text = msg.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    const raw = extractJson(text);
    const { legend, usedAi } = mergeLegend(raw, req);
    if (!usedAi) console.warn("legend AI output rejected:", msg.stop_reason, msg.content.map((b) => b.type).join(","));
    return { legend: usedAi ? legend : null, advice: checkedReplayAdvice(raw, req) };
  } catch (e) {
    console.warn("Legend generation failed");
    return null;
  }
}

export default async (request: Request, _context: Context) => {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BODY) return json({ error: "Body too large" }, 413);
  const text = await request.text();
  if (text.length > MAX_BODY) return json({ error: "Body too large" }, 413);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const req = validateLegendRequest(body);
  if (!req) return json({ error: "Invalid request" }, 400);

  const aiConfigured = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_BASE_URL);
  const ai = aiConfigured && (await withinBudget()) ? await aiLegend(req) : null;
  const legend = ai?.legend ?? templateLegend(req);

  const payload: SkyPayload = {
    name: legend.name,
    legend: legend.legend,
    sparks: req.builds,
    fallen: req.failed,
    projects: req.projects,
    buildMinutes: req.buildMinutes,
    peakHour: req.peakHour,
    weeks: req.weeks,
    hours: req.hours,
    iat: Date.now(),
  };
  const res: LegendResponse = { legend, source: ai?.legend ? "ai" : "template", replayAdvice: ai?.advice, token: signPayload(payload, signingSecret()) };
  return json(res);
};

export const config: Config = {
  path: "/api/legend",
  method: "POST",
  rateLimit: { windowLimit: 6, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
