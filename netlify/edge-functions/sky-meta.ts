import type { Config, Context } from "@netlify/edge-functions";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const META_RE = /<meta\s+[^>]*(?:name|property)\s*=\s*["'](?:description|og:title|og:description|og:image|og:url|og:type|twitter:card|twitter:title|twitter:description|twitter:image)["'][^>]*>\s*/gi;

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
    const sky = (await skyRes.json()) as { name: string; legend: string; hasPoster: boolean };
    if (typeof sky?.name !== "string" || typeof sky?.legend !== "string") return page;

    const title = esc(`${sky.name} - Unwrapped`);
    const description = esc(sky.legend);
    const image = sky.hasPoster ? `${url.origin}/api/skies/${id}/poster.jpg` : null;
    const tags = [
      `<meta name="description" content="${description}">`,
      `<meta property="og:type" content="website">`,
      `<meta property="og:url" content="${esc(`${url.origin}/sky/${id}`)}">`,
      `<meta property="og:title" content="${title}">`,
      `<meta property="og:description" content="${description}">`,
      `<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}">`,
      `<meta name="twitter:title" content="${title}">`,
      `<meta name="twitter:description" content="${description}">`,
      ...(image ? [`<meta property="og:image" content="${esc(image)}">`, `<meta name="twitter:image" content="${esc(image)}">`] : []),
    ].join("\n    ");

    let html = (await page.text()).replace(META_RE, "");
    html = /<title>[\s\S]*?<\/title>/i.test(html)
      ? html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`)
      : html.replace(/<\/head>/i, `<title>${title}</title></head>`);
    html = html.replace(/<\/head>/i, `    ${tags}\n  </head>`);

    const headers = new Headers(page.headers);
    headers.delete("content-length");
    headers.delete("etag");
    return new Response(html, { status: page.status, headers });
  } catch {
    return page ?? context.next();
  }
};

export const config: Config = { path: "/sky/*" };
