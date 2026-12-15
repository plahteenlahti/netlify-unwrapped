import { API_BASE, createClient } from "./netlify";
import type { Publish } from "./replay";
import { DEPLOY_CREDITS } from "./replay";

export function releaseQuestion(example: Publish[]) {
  const first = example[0];
  const last = example[example.length - 1];
  const savings = (example.length - 1) * DEPLOY_CREDITS;
  return [
    `This project published to production ${example.length} times between ${new Date(first.at).toISOString()} and ${new Date(last.at).toISOString()}.`,
    `Grouping all of these would hypothetically save ${savings} deploy credits on a credit-based plan. Timing alone does not establish that they belong together.`,
    "Inspect the available project files for how changes reach production. Cite the file and setting behind your most useful finding. If the trigger or purpose of these releases is unknown, say what the owner should check.",
    "Recommend one concrete way to review related work together while preserving urgent releases. Reply in plain text, under 120 words.",
  ].join("\n\n");
}

export async function startReview(token: string, example: Publish[], signal: AbortSignal): Promise<string> {
  const last = example[example.length - 1];
  if (!last?.siteId) throw new Error("Missing project ID.");
  // A retry after a lost response could start a second billable run.
  const response = await fetch(`${API_BASE}/sites/${encodeURIComponent(last.siteId)}/agent_runners`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "ask", effort: "low", deploy_id: last.deployId, prompt: releaseQuestion(example) }),
    signal,
  });
  if (!response.ok) {
    if (response.status === 401) throw new Error("Sign in again to start an agent review.");
    if (response.status === 403) throw new Error("Check your Netlify role, plan and team AI settings.");
    if ([404, 422].includes(response.status)) throw new Error("Check that Agent Runners is enabled and the selected deploy is still available.");
    if (response.status === 429) throw new Error("Your team has reached an agent concurrency or credit limit.");
    throw new Error("Check Agent runs in Netlify before trying again.");
  }
  const run = await response.json();
  if (typeof run.id !== "string" || !run.id) throw new Error("Check Agent runs in Netlify for this review.");
  return run.id;
}

export type ReviewSession = { state: string; result?: string };
export async function readReview(token: string, id: string, signal: AbortSignal) {
  const client = createClient(token, { signal });
  const sessions = await client.get<ReviewSession[]>(`/agent_runners/${encodeURIComponent(id)}/sessions?order_by=asc&per_page=1`);
  return sessions[0];
}
