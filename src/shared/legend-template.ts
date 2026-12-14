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
    ? `This year a fox ran across ${plural(req.projects, "project", "projects")}, and its tail swept ${plural(req.builds, "spark", "sparks")} into the sky. ` +
      `The fires burned brightest in ${month}, and the fox liked to run near ${hour}. ` +
      `Over ${plural(req.buildMinutes, "minute", "minutes")} of building, the sky kept every light.`
    : "This year the fox rested under a still sky. The snow is quiet, and the next spark is waiting.";

  const sparks = hasYear
    ? `${plural(req.builds, "build", "builds")} this year: each one a spark from the fox's tail.`
    : "No builds yet this year. The sky is ready for the first spark.";

  const year = hasYear
    ? `You built in ${plural(req.activeWeeks, "week", "weeks")}, burned brightest in ${month}` +
      (req.quietStretch > 0 ? `, and rested for ${plural(req.quietStretch, "week", "weeks")} at most.` : ", and never went quiet.")
    : "A quiet year. The fox waits for the first cold night.";

  const hourCaption = req.keptCount > 0
    ? `Your kept deploys liked ${day}s around ${hour}.`
    : "Netlify kept no deploys to read the hour from.";

  const embers = req.keptCount === 0
    ? "No kept deploys, so no fallen sparks to count."
    : req.failed === 0
      ? `Not one of your ${plural(req.keptCount, "kept deploy", "kept deploys")} fell. A clean sky.`
      : req.medianRecoveryMin !== null
        ? `${plural(req.failed, "spark", "sparks")} fell, and you lit the next one in about ${plural(Math.round(req.medianRecoveryMin), "minute", "minutes")}.`
        : `${plural(req.failed, "spark", "sparks")} fell, and the fox ran on.`;

  const word = req.topWords[0];
  const wordLine = word
    ? `Your favourite commit word was "${word}". The fox keeps that one secret.`
    : "Your commit words stay with you. The fox does not tell.";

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
