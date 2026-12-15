import type { Legend, ReplayAdvice } from "../../../src/shared/api";
import { sql } from "./db";
import { sha256 } from "./sign";

type Analysis = { legend: Legend | null; advice?: ReplayAdvice };

async function verifiedTeam(request: Request) {
  const slug = request.headers.get("x-unwrapped-team");
  const authorization = request.headers.get("authorization");
  if (!slug || !authorization?.startsWith("Bearer ")) return null;
  const response = await fetch("https://api.netlify.com/api/v1/accounts", {
    headers: { authorization },
    redirect: "error",
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) return null;
  const accounts = (await response.json()) as { slug: string; id: string }[];
  const team = accounts.find((account) => account.slug === slug);
  return typeof team?.id === "string" && team.id ? sha256("recap-team:" + team.id) : null;
}

export async function dailyAnalysis(
  request: Request,
  prompt: string,
  generate: () => Promise<Analysis | null>,
) {
  try {
    const team = await verifiedTeam(request);
    if (!team) return null;
    const db = sql();
    if (!db) return null;
    const fingerprint = sha256(prompt);
    const day = new Date().toISOString().slice(0, 10);
    await db`DELETE FROM daily_analysis WHERE day < ${day}::date`;
    // Claim before calling the provider, even if a concurrent request or a timeout follows.
    const claimed = await db<{ day: string }>`
      INSERT INTO daily_analysis (team_hash, day, fingerprint)
      VALUES (${team}, ${day}::date, ${fingerprint})
      ON CONFLICT (team_hash) DO NOTHING RETURNING day`;
    if (!claimed.length) {
      const [cached] = await db<{ result: Analysis | null }>`
        SELECT result FROM daily_analysis
        WHERE team_hash = ${team} AND day = ${day}::date AND fingerprint = ${fingerprint}`;
      return cached?.result ?? null;
    }
    const cap = Number(process.env.LEGEND_DAILY_CAP ?? 500);
    if (!Number.isSafeInteger(cap) || cap <= 0) return null;
    const [budget] = await db<{ calls: number }>`
      INSERT INTO legend_budget (day, calls) VALUES (${day}::date, 1)
      ON CONFLICT (day) DO UPDATE SET calls = legend_budget.calls + 1
      WHERE legend_budget.calls < ${cap}
      RETURNING calls`;
    if (!budget || Number(budget.calls) > cap) return null;
    const result = await generate();
    if (result) {
      await db`UPDATE daily_analysis SET result = ${JSON.stringify(result)}::jsonb
        WHERE team_hash = ${team} AND day = ${day}::date`;
    }
    return result;
  } catch {
    console.warn("Daily analysis unavailable. Using the local summary.");
    return null;
  }
}
