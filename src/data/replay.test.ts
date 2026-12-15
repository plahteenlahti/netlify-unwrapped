import { expect, it } from "vitest";
import { compareReplays, replayEvidence, replayReleases } from "./replay";

it("keeps projects separate and measures each window from the first publish", () => {
  const events = [50, 30, 0].map(minute => ({ project: "docs", at: minute * 60_000 }));
  events.push({ project: "shop", at: 60_000 });
  const result = replayReleases(events, 30);
  expect(result.credits).toBe(15);
  expect(result.example.map(p => p.at)).toEqual([0, 30 * 60_000]);
  expect(replayReleases(events, 60).credits).toBe(30);
  expect(replayReleases([], 30).avoided).toBe(0);
});

it("ranks recurring project savings above a single large burst and prefers the shortest tied window", () => {
  const events = (project: string, minutes: number[]) => minutes.map(min => ({ project, at: min * 60_000 }));
  const result = compareReplays([
    ...events("shop", [0, 7, 14]),
    ...events("docs", [0, 20, 200, 220, 400, 420]),
  ]);
  expect(result.best).toMatchObject({ project: "docs", minutes: 30, avoided: 3, groups: 3 });
  expect(result.windows[1].credits).toBe(75);
  expect(result.windows[1].ranked[0].example).toHaveLength(2);
  expect(replayEvidence(result.windows)).toEqual([
    { minutes: 15, avoided: 2, groups: 1, publishes: 3 },
    { minutes: 30, avoided: 3, groups: 3, publishes: 6 },
    { minutes: 60, avoided: 3, groups: 3, publishes: 6 },
  ]);
  expect(compareReplays(events("quiet", [0, 120])).best).toBeUndefined();
});
