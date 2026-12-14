import type { LegendRequest } from "../../../src/shared/api";

export const goodRequest = (): LegendRequest => ({
  builds: 1234,
  buildMinutes: 5678,
  projects: 12,
  projectsStarted: 3,
  activeWeeks: 40,
  brightestWeek: 22,
  quietStretch: 4,
  weeks: Array.from({ length: 53 }, (_, i) => (i === 22 ? 90 : i % 3)),
  hours: Array.from({ length: 24 }, (_, i) => (i === 23 ? 50 : 1)),
  weekdays: [5, 6, 7, 8, 9, 2, 1],
  peakHour: 23,
  peakWeekday: 3,
  keptCount: 300,
  keptDays: 120,
  failed: 7,
  medianRecoveryMin: 12.4,
  topWords: ["fix", "deploy-fix", "readme"],
});
