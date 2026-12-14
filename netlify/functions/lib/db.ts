import { getDatabase } from "@netlify/database";

type Sql = ReturnType<typeof getDatabase>["sql"];

let cached: Sql | null = null;

export function sql(): Sql | null {
  if (cached) return cached;
  try {
    cached = getDatabase().sql;
    return cached;
  } catch (e) {
    console.warn("Netlify Database is not available:", (e as Error).message);
    return null;
  }
}

export const pgIntArray = (a: number[]) => `{${a.map((x) => Math.trunc(x)).join(",")}}`;

export function toIntArray(v: unknown): number[] {
  if (Array.isArray(v)) return v.map(Number);
  if (typeof v === "string") {
    const inner = v.replace(/^\{|\}$/g, "");
    return inner === "" ? [] : inner.split(",").map(Number);
  }
  return [];
}

export const toIso = (v: unknown) => (v instanceof Date ? v.toISOString() : new Date(String(v)).toISOString());
