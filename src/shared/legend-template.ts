import type { Legend, LegendRequest } from "./api";

export const LIMITS = { nameChars: 40, legend: 320, caption: 140, wordLine: 140 } as const;

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const hourLabel = (h: number) => `${String(h).padStart(2, "0")}:00`;

export function weekMonth(index: number): string {
  const d = new Date(Date.UTC(2026, 0, 1 + 7 * index + 3));
  return MONTHS[d.getUTCMonth()];
}

export function season(index: number): "Winter" | "Spring" | "Summer" | "Autumn" {
  const m = new Date(Date.UTC(2026, 0, 1 + 7 * index + 3)).getUTCMonth();
  if (m <= 1 || m === 11) return "Winter";
  if (m <= 4) return "Spring";
  if (m <= 7) return "Summer";
  return "Autumn";
}

export function foxForHour(h: number): string {
  if (h < 5) return "Midnight Fox";
  if (h < 9) return "Dawn Fox";
  if (h < 12) return "Morning Fox";
  if (h < 17) return "Daylight Fox";
  if (h < 21) return "Dusk Fox";
  return "Night Fox";
}

const n = (x: number) => x.toLocaleString("en-US");
const plural = (x: number, one: string, many: string) => `${n(x)} ${x === 1 ? one : many}`;

export function templateLegend(req: LegendRequest): Legend {
  const fox = foxForHour(req.peakHour);
  const hasYear = req.builds > 0;
  const name = hasYear ? `The ${fox} of ${season(req.brightestWeek)}` : "The Quiet Fox";
  const month = weekMonth(req.brightestWeek);
  const hour = hourLabel(req.peakHour);
  const day = WEEKDAYS[req.peakWeekday];

  const legend = hasYear
    ? `A fox ran across ${plural(req.projects, "project", "projects")} this year and threw ${plural(req.builds, "spark", "sparks")} into the sky. ` +
      `It ran hardest in ${month}, most often around ${hour}, and spent ${plural(req.buildMinutes, "minute", "minutes")} building.`
    : "The fox slept this year. Push one build and the sky lights up.";

  const sparks = hasYear
    ? `Each of your ${plural(req.builds, "build", "builds")} is one spark from the fox's tail.`
    : "No builds yet this year.";

  const year = hasYear
    ? `Busiest in ${month}. ` +
      (req.quietStretch > 0 ? `Your longest break was ${plural(req.quietStretch, "week", "weeks")}.` : "You never took a week off.")
    : "No builds yet this year.";

  const hourCaption = req.keptCount > 0
    ? `Most of your deploys went out on ${day}s around ${hour}.`
    : "No recent deploys to read the hour from.";

  const embers = req.keptCount === 0
    ? "No recent deploys to check."
    : req.failed === 0
      ? `None of your last ${plural(req.keptCount, "deploy", "deploys")} failed.`
      : req.medianRecoveryMin !== null
        ? `${plural(req.failed, "deploy", "deploys")} failed. You had the next one live in about ${plural(Math.round(req.medianRecoveryMin), "minute", "minutes")}.`
        : `${plural(req.failed, "deploy", "deploys")} failed.`;

  const word = req.topWords[0];
  const wordLine = word
    ? `Your most used commit word: "${word}".`
    : "";

  return {
    name,
    legend: legend.slice(0, LIMITS.legend),
    captions: {
      sparks: sparks.slice(0, LIMITS.caption),
      year: year.slice(0, LIMITS.caption),
      hour: hourCaption.slice(0, LIMITS.caption),
      embers: embers.slice(0, LIMITS.caption),
    },
    wordLine: wordLine.slice(0, LIMITS.wordLine),
  };
}
