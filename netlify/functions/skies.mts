import type { Config, Context } from "@netlify/functions";
import type { Gallery, ShareRequest, SharedSky } from "../../src/shared/api";
import { pgIntArray, sql, toIntArray, toIso } from "./lib/db";
import { newId, sha256, signingSecret, verifyToken } from "./lib/sign";
import { SKY_ID, validateFirstName, validatePoster } from "./lib/validate";

const MAX_BODY = 1024 * 1024;

const json = (body: unknown, status: number, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });

// Only Netlify can establish which account owns a share. Never accept an ID from the form.
async function ownerHash(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return null;
  const response = await fetch("https://api.netlify.com/api/v1/user", {
    headers: { authorization }, redirect: "error", signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return null;
  const { id } = await response.json() as { id?: string };
  return typeof id === "string" && id.length ? sha256("unwrapped-owner:" + id) : null;
}

async function deleteAll(request: Request) {
  const owner = await ownerHash(request);
  if (!owner) return json({ error: "Sign in again" }, 401);
  const db = sql();
  if (!db) return unavailable();
  const deleted = await db<{id:string}>`DELETE FROM skies WHERE owner_hash = ${owner} RETURNING id`;
  return json({ deleted: deleted.length }, 200);
}

type Row = {
  id: string;
  created_at: unknown;
  name: string;
  legend?: string;
  first_name?: string | null;
  sparks: number;
  fallen: number;
  projects: number;
  build_minutes: number;
  peak_hour: number;
  weeks: unknown;
  hours: unknown;
  has_poster: boolean;
};

const toSky = (r: Row) => ({
  id: r.id,
  createdAt: toIso(r.created_at),
  name: r.name,
  sparks: Number(r.sparks),
  fallen: Number(r.fallen),
  projects: Number(r.projects),
  buildMinutes: Number(r.build_minutes),
  peakHour: Number(r.peak_hour),
  weeks: toIntArray(r.weeks),
  hours: toIntArray(r.hours),
  hasPoster: Boolean(r.has_poster),
});

const unavailable = () => json({ error: "Database unavailable" }, 503);

async function gallery() {
  const db = sql();
  if (!db) return unavailable();
  const [rows, sums, counts] = await Promise.all([
    db<Row>`
      SELECT id, created_at, name, sparks, fallen, projects, build_minutes, peak_hour, weeks, hours,
        poster IS NOT NULL AS has_poster
      FROM skies ORDER BY created_at DESC LIMIT 300`,
    db<{ i: number; total: number }>`
      SELECT u.i::int AS i, sum(u.w)::int AS total
      FROM skies, unnest(skies.weeks) WITH ORDINALITY AS u(w, i)
      GROUP BY u.i`,
    db<{ total: number }>`SELECT count(*)::int AS total FROM skies`,
  ]);
  const weeks = new Array(53).fill(0);
  for (const s of sums) if (s.i >= 1 && s.i <= 53) weeks[Number(s.i) - 1] = Number(s.total);
  const body: Gallery = { skies: rows.map(toSky), weeks, total: Number(counts[0]?.total ?? 0) };
  return json(body, 200);
}

async function one(id: string) {
  const db = sql();
  if (!db) return unavailable();
  const rows = await db<Row>`
    SELECT id, created_at, name, legend, first_name, sparks, fallen, projects, build_minutes, peak_hour,
      weeks, hours, poster IS NOT NULL AS has_poster
    FROM skies WHERE id = ${id}`;
  if (!rows[0]) return json({ error: "Not found" }, 404);
  const r = rows[0];
  const body: SharedSky = { ...toSky(r), legend: r.legend ?? "", firstName: r.first_name ?? null };
  return json(body, 200);
}

async function poster(id: string) {
  const db = sql();
  if (!db) return unavailable();
  const rows = await db<{ b64: string | null }>`SELECT encode(poster, 'base64') AS b64 FROM skies WHERE id = ${id}`;
  const b64 = rows[0]?.b64;
  if (!b64) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  const bytes = Buffer.from(b64.replace(/\s+/g, ""), "base64");
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: { "content-type": "image/jpeg", "content-length": String(bytes.length), "cache-control": "no-store" },
  });
}

async function share(request: Request) {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return json({ error: "Body too large" }, 413);
  const text = await request.text();
  if (text.length > MAX_BODY) return json({ error: "Body too large" }, 413);
  let body: ShareRequest;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  if (!body || typeof body !== "object") return json({ error: "Invalid request" }, 400);
  const payload = verifyToken(body.token, signingSecret());
  if (!payload) return json({ error: "Invalid or expired token" }, 400);
  const firstName = validateFirstName(body.firstName);
  if (!firstName.ok) return json({ error: "Invalid first name" }, 400);
  const posterB64 = validatePoster(body.poster);
  if (!posterB64.ok) return json({ error: "Invalid poster" }, 400);

  const db = sql();
  if (!db) return unavailable();
  const owner = await ownerHash(request);
  if (!owner) return json({ error: "Sign in again" }, 401);
  const tokenHash = sha256(owner + ":" + body.token);
  const id = newId();
  const inserted = await db<{ id: string }>`
    INSERT INTO skies (id, name, legend, first_name, sparks, fallen, projects, build_minutes, peak_hour,
      weeks, hours, poster, token_hash, owner_hash)
    VALUES (${id}, ${payload.name}, ${payload.legend}, ${firstName.value}, ${payload.sparks}, ${payload.fallen},
      ${payload.projects}, ${payload.buildMinutes}, ${payload.peakHour}, ${pgIntArray(payload.weeks)}::smallint[],
      ${pgIntArray(payload.hours)}::smallint[], decode(${posterB64.value}::text, 'base64'), ${tokenHash}, ${owner})
    ON CONFLICT (token_hash) DO NOTHING
    RETURNING id`;
  if (!inserted[0]) {
    const existing = await db<{ id: string }>`SELECT id FROM skies WHERE token_hash = ${tokenHash}`;
    return json({ id: existing[0]?.id }, 200);
  }
  return json({ id }, 201);
}

export default async (request: Request, context: Context) => {
  try {
    const id = context.params?.id;
    if (!id && request.method === "DELETE") return await deleteAll(request);
    if (!id && request.method === "POST") return await share(request);
    if (request.method !== "GET" && request.method !== "HEAD") return json({ error: "Method not allowed" }, 405);
    if (id && !SKY_ID.test(id)) return json({ error: "Not found" }, 404);
    let response: Response;
    if (!id) response = await gallery();
    else if (new URL(request.url).pathname.endsWith("/poster.jpg")) response = await poster(id);
    else response = await one(id);
    return request.method === "HEAD" ? new Response(null, { status: response.status, headers: response.headers }) : response;
  } catch (e) {
    console.error("skies failed:", (e as Error).message);
    return json({ error: "Server error" }, 500);
  }
};

export const config: Config = {
  path: ["/api/skies", "/api/skies/:id", "/api/skies/:id/poster.jpg"],
};
