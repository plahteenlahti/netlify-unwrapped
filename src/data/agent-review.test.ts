import { afterEach, expect, it, vi } from "vitest";
import { readReview, startReview } from "./agent-review";

const signal = new AbortController().signal;
const example = [0, 60_000].map((at, i) => ({ project: "docs", siteId: "site", deployId: String(i), at }));
afterEach(() => vi.unstubAllGlobals());

it("starts a read-only review on the last deploy in the example and reads its answer", async () => {
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({ id: "run" }))
    .mockResolvedValueOnce(Response.json([{ state: "done", result: "Review answer" }]));
  vi.stubGlobal("fetch", fetcher);
  expect(await startReview("test", example, signal)).toBe("run");
  const [url, init] = fetcher.mock.calls[0];
  expect(url).toBe("https://api.netlify.com/api/v1/sites/site/agent_runners");
  expect(JSON.parse(init.body)).toMatchObject({ mode: "ask", deploy_id: "1", prompt: expect.stringContaining("15 deploy credits") });
  expect(await readReview("test", "run", signal)).toEqual({ state: "done", result: "Review answer" });
});

it("never retries a billable request on a credit limit or a lost response", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(new Response(null, { status: 429 })).mockRejectedValueOnce(new TypeError("fetch failed"));
  vi.stubGlobal("fetch", fetcher);
  await expect(startReview("test", example, signal)).rejects.toThrow("credit limit");
  await expect(startReview("test", example, signal)).rejects.toThrow("fetch failed");
  expect(fetcher).toHaveBeenCalledTimes(2);
});
