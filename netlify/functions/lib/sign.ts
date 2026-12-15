import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type { SkyPayload } from "../../../src/shared/api";

const DEV_SECRET = "fox-fires-dev-secret-not-for-production";
export const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
let warned = false;

export function signingSecret(): string {
  const s = process.env.SKY_SIGNING_SECRET;
  if (s) return s;
  if (process.env.CONTEXT === "production") throw new Error("Missing production signing configuration");
  if (!warned) {
    warned = true;
    console.warn("SKY_SIGNING_SECRET is not set; using the dev secret");
  }
  return DEV_SECRET;
}

const mac = (secret: string, data: string) => createHmac("sha256", secret).update(data).digest();

export function signPayload(payload: SkyPayload, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${mac(secret, body).toString("base64url")}`;
}

const intArray = (v: unknown, len: number) =>
  Array.isArray(v) && v.length === len && v.every((x) => Number.isInteger(x) && x >= 0 && x <= 32767);
const nonNegInt = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 2_000_000_000;

export function verifyToken(token: unknown, secret: string, now = Date.now()): SkyPayload | null {
  if (typeof token !== "string" || token.length > 8192) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  const expected = mac(secret, parts[0]);
  const given = Buffer.from(parts[1], "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  let p: SkyPayload;
  try {
    p = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!p || typeof p !== "object") return null;
  if (typeof p.name !== "string" || typeof p.legend !== "string") return null;
  if (![p.sparks, p.fallen, p.projects, p.buildMinutes].every(nonNegInt) || !Number.isSafeInteger(p.iat)) return null;
  if (!Number.isInteger(p.peakHour) || p.peakHour < 0 || p.peakHour > 23) return null;
  if (!intArray(p.weeks, 53) || !intArray(p.hours, 24)) return null;
  if (p.iat > now + 60_000 || now - p.iat > TOKEN_TTL_MS) return null;
  return p;
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
export const newId = (len = 10) => Array.from({ length: len }, () => BASE62[randomInt(62)]).join("");
