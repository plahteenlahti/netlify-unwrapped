import type { Config, Context } from "@netlify/edge-functions";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const META_RE = /<meta\s+[^>]*(?:name|property)\s*=\s*["'](?:description|og:title|og:description|og:image(?::(?:alt|width|height|type))?|og:url|og:type|twitter:card|twitter:title|twitter:description|twitter:image(?::alt)?)["'][^>]*>\s*/gi;

export default async (request: Request, context: Context) => {
  let page: Response | undefined;
  try {
    const url = new URL(request.url);
    const id = url.pathname.split("/")[2] ?? "";
    if (!/^[0-9A-Za-z]{10}$/.test(id)) return context.next();

    const skyPending = fetch(`${url.origin}/api/skies/${id}`).catch(() => null);
    page = await context.next();
    const skyRes = await skyPending;
    if (!skyRes || !skyRes.ok || !page.ok || !(page.headers.get("content-type") ?? "").includes("text/html")) return page;
    const sky = (await skyRes.json()) as { name: string; legend: string; hasPoster: boolean; firstName?: string; projects: number };
    if (typeof sky?.name !== "string" || typeof sky?.legend !== "string") return page;

    const title = esc(`${sky.firstName ? sky.firstName + "’s" : "Our"} 2026 on Netlify · Unwrapped`);
    const description = esc(sky.legend);
    const image = sky.hasPoster ? `${url.origin}/api/skies/${id}/poster.jpg` : `${url.origin}/og.jpg`;
    const alt = esc(sky.hasPoster ? `Illustrated Netlify year in review for ${sky.projects} projects. ${sky.legend}` : "Unwrapped. A fox under the northern lights.");
    const tags = [
      `<meta name="description" content="${description}">`,
      `<meta property="og:type" content="website">`,
      `<meta property="og:url" content="${esc(`${url.origin}/sky/${id}`)}">`,
      `<meta property="og:title" content="${title}">`,
      `<meta property="og:description" content="${description}">`,
      `<meta name="twitter:card" content="summary_large_image">`,
      `<meta name="twitter:title" content="${title}">`,
      `<meta name="twitter:description" content="${description}">`,
      `<meta property="og:image" content="${esc(image)}">`,
      '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:type" content="image/jpeg">',
      `<meta property="og:image:alt" content="${alt}"><meta name="twitter:image:alt" content="${alt}">`,
      `<meta name="twitter:image" content="${esc(image)}">`,
    ].join("\n    ");

    let html = (await page.text()).replace(META_RE, "");
    html = /<title>[\s\S]*?<\/title>/i.test(html)
      ? html.replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${title}</title>`)
      : html.replace(/<\/head>/i, `<title>${title}</title></head>`);
    html = html.replace(/<\/head>/i, () => `    ${tags}\n  </head>`);

    const headers = new Headers(page.headers);
    headers.delete("content-length");
    headers.delete("etag");
    headers.set("cache-control", "no-store");
    headers.set("netlify-cdn-cache-control", "no-store");
    return new Response(html, { status: page.status, headers });
  } catch {
    return page ?? context.next();
  }
};

export const config: Config = { path: "/sky/*" };
