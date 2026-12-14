import { describe, expect, it } from "vitest";
import { goodRequest } from "./fixtures";
import { validateFirstName, validateLegendRequest, validatePoster } from "./validate";

describe("validateLegendRequest", () => {
  it("accepts a good request", () => {
    expect(validateLegendRequest(goodRequest())).toEqual(goodRequest());
    expect(validateLegendRequest({ ...goodRequest(), medianRecoveryMin: null, topWords: [] })).not.toBeNull();
  });

  it.each([
    ["not an object", null],
    ["an array", []],
    ["an extra key", { ...goodRequest(), extra: 1 }],
    ["a missing key", (({ builds: _b, ...r }) => r)(goodRequest())],
    ["a string number", { ...goodRequest(), builds: "12" }],
    ["a negative number", { ...goodRequest(), failed: -1 }],
    ["a float", { ...goodRequest(), projects: 1.5 }],
    ["peakHour 24", { ...goodRequest(), peakHour: 24 }],
    ["peakWeekday 7", { ...goodRequest(), peakWeekday: 7 }],
    ["brightestWeek 53", { ...goodRequest(), brightestWeek: 53 }],
    ["52 weeks", { ...goodRequest(), weeks: new Array(52).fill(0) }],
    ["23 hours", { ...goodRequest(), hours: new Array(23).fill(0) }],
    ["8 weekdays", { ...goodRequest(), weekdays: new Array(8).fill(0) }],
    ["a negative week", { ...goodRequest(), weeks: [-1, ...new Array(52).fill(0)] }],
    ["a huge builds", { ...goodRequest(), builds: 1e12 }],
    ["NaN recovery", { ...goodRequest(), medianRecoveryMin: Number.NaN }],
    ["13 words", { ...goodRequest(), topWords: Array.from({ length: 13 }, (_, i) => `w${i}`) }],
    ["an uppercase word", { ...goodRequest(), topWords: ["Fix"] }],
    ["a short word", { ...goodRequest(), topWords: ["a"] }],
    ["a long word", { ...goodRequest(), topWords: ["a".repeat(21)] }],
    ["a word with a space", { ...goodRequest(), topWords: ["no way"] }],
  ])("rejects %s", (_, body) => {
    expect(validateLegendRequest(body)).toBeNull();
  });
});

describe("validateFirstName", () => {
  it("accepts names and trims", () => {
    expect(validateFirstName("  Perttu ")).toEqual({ ok: true, value: "Perttu" });
    expect(validateFirstName("Anna-Liisa")).toEqual({ ok: true, value: "Anna-Liisa" });
    expect(validateFirstName("O'Brien")).toEqual({ ok: true, value: "O'Brien" });
    expect(validateFirstName("Jyväskylä Äijä")).toEqual({ ok: true, value: "Jyväskylä Äijä" });
    expect(validateFirstName(undefined)).toEqual({ ok: true, value: null });
    expect(validateFirstName("   ")).toEqual({ ok: true, value: null });
  });

  it.each(["-Anna", "'x", "Anna1", "<b>", "a".repeat(25), "Ann@", 42])("rejects %s", (v) => {
    expect(validateFirstName(v).ok).toBe(false);
  });
});

describe("validatePoster", () => {
  const jpeg = (bytes: number) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(bytes - 4)]).toString("base64");

  it("accepts a small JPEG and no poster", () => {
    expect(validatePoster(jpeg(1000)).ok).toBe(true);
    expect(validatePoster(jpeg(600 * 1024)).ok).toBe(true);
    expect(validatePoster(undefined)).toEqual({ ok: true, value: null });
  });

  it("rejects bad posters", () => {
    expect(validatePoster(jpeg(600 * 1024 + 1)).ok).toBe(false);
    expect(validatePoster(Buffer.from("\x89PNG\r\n\x1a\n0000").toString("base64")).ok).toBe(false);
    expect(validatePoster(`data:image/jpeg;base64,${jpeg(100)}`).ok).toBe(false);
    expect(validatePoster("/9j/!!!!").ok).toBe(false);
    expect(validatePoster("/9j/4AA").ok).toBe(false);
    expect(validatePoster(123).ok).toBe(false);
  });
});
