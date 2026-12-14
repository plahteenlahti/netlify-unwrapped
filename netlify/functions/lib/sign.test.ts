import { describe, expect, it } from "vitest";
import type { SkyPayload } from "../../../src/shared/api";
import { TOKEN_TTL_MS, newId, sha256, signPayload, verifyToken } from "./sign";

const payload = (iat = Date.now()): SkyPayload => ({
  name: "The Midnight Fox",
  legend: "A fox ran.",
  sparks: 10,
  fallen: 1,
  projects: 2,
  buildMinutes: 30,
  peakHour: 23,
  weeks: new Array(53).fill(1),
  hours: new Array(24).fill(2),
  iat,
});

describe("sign / verify", () => {
  it("round trips", () => {
    const p = payload();
    expect(verifyToken(signPayload(p, "s"), "s")).toEqual(p);
  });

  it("rejects a tampered payload", () => {
    const token = signPayload(payload(), "s");
    const [body, sig] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ ...payload(), sparks: 99999 })).toString("base64url");
    expect(verifyToken(`${forged}.${sig}`, "s")).toBeNull();
    expect(verifyToken(`${body}.${sig.slice(0, -2)}AA`, "s")).toBeNull();
    expect(verifyToken(token, "other")).toBeNull();
    expect(verifyToken("garbage", "s")).toBeNull();
    expect(verifyToken(undefined, "s")).toBeNull();
  });

  it("rejects an expired or future iat", () => {
    const now = Date.now();
    expect(verifyToken(signPayload(payload(now - TOKEN_TTL_MS - 1), "s"), "s", now)).toBeNull();
    expect(verifyToken(signPayload(payload(now - TOKEN_TTL_MS + 1000), "s"), "s", now)).not.toBeNull();
    expect(verifyToken(signPayload(payload(now + 3_600_000), "s"), "s", now)).toBeNull();
  });

  it("rejects a signed payload with a bad shape", () => {
    expect(verifyToken(signPayload({ ...payload(), weeks: [1] }, "s"), "s")).toBeNull();
  });
});

describe("ids", () => {
  it("makes 10-char base62 ids", () => {
    const ids = new Set(Array.from({ length: 200 }, () => newId()));
    expect(ids.size).toBe(200);
    for (const id of ids) expect(id).toMatch(/^[0-9A-Za-z]{10}$/);
    expect(sha256("x")).toHaveLength(64);
  });
});
