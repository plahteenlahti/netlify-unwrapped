import { afterEach, expect, it, vi } from "vitest";
import meta from "../../edge-functions/sky-meta";
import type { Context } from "@netlify/edge-functions";
import { readFileSync } from "node:fs";

afterEach(() => vi.unstubAllGlobals());

it.each([true, false])(
  "returns the illustrated social card in crawler HTML (poster = %s)",
  async (hasPoster) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({
          name: "Year in review",
          legend: "A & B ran 19 builds.",
          projects: 2,
          firstName: "Aino",
          hasPoster,
        }),
      ),
    );
    const ctx = {
      next: async () =>
        new Response(readFileSync("index.html", "utf8"), { headers: { "content-type": "text/html" } }),
    } as Context;
    const response = await meta(new Request("https://wrapped.netli.fyi/sky/1234567890"), ctx);
    const html = await response.text();
    const url = "https://wrapped.netli.fyi/" + (hasPoster ? "api/skies/1234567890/poster.jpg" : "og.jpg");
    expect(html.match(/property="og:image"/g)).toHaveLength(1);
    expect(html).toContain(`property="og:image" content="${url}"`);
    expect(html).toContain(`name="twitter:image" content="${url}"`);
    expect(html).toContain('property="og:image:width" content="1200"');
    expect(html).toContain("Aino’s 2026 on Netlify");
    expect(html).toContain("A &amp; B ran 19 builds.");
  },
);
