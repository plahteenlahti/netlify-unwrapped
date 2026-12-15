import { afterEach, expect, it, vi } from "vitest";
import { collectYear } from "./collect";

afterEach(() => vi.unstubAllGlobals());

it("counts only published production releases with a known timestamp in the review period", async () => {
  const at = "2026-03-01T10:00:00Z";
  const ready = { context: "production", state: "ready", created_at: at, published_at: at };
  const deployments = [
    { ...ready, id: "published" },
    { ...ready, id: "published" },
    { ...ready, context: "deploy-preview" },
    { ...ready, context: "branch-deploy" },
    { ...ready, context: null },
    { ...ready, draft: true },
    { ...ready, state: "error" },
    { ...ready, published_at: null },
    { ...ready, published_at: "2027-01-01T00:00:00Z" },
  ];
  vi.stubGlobal("fetch", async (url: string) => {
    const path = new URL(url).pathname.replace("/api/v1", "");
    switch (path) {
      case "/user": return Response.json({ full_name: "Test Builder" });
      case "/accounts": return Response.json([{ slug: "test" }]);
      case "/sites": return Response.json([{ id: "p1", name: "test-site", account_slug: "test" }]);
      case "/test/builds/per_site": return Response.json({ data: [] });
      case "/sites/p1/deploys": return Response.json(deployments);
      default: throw new Error(path);
    }
  });
  const result = await collectYear("test", { now: new Date("2026-04-01T12:00:00Z"), timeZone: "UTC" });
  if ("needTeam" in result) throw new Error("Expected one team");
  expect(result.kept.publishes).toEqual([{ project: "test-site", siteId: "p1", deployId: "published", at: Date.parse(at) }]);
});
