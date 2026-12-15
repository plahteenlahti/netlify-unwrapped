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

const n = (x: number) => x.toLocaleString("en-US");
const plural = (x: number, one: string, many: string) => `${n(x)} ${x === 1 ? one : many}`;

export function templateLegend(req: LegendRequest): Legend {
  const unit = req.weekBasis === "deploys" ? "recent deploy" : "build";
  const month = weekMonth(req.brightestWeek);
  const name = "Your Netlify year";
  const legend = req.builds
    ? `You recorded ${plural(req.builds,unit,unit+"s")} across ${plural(req.projects,"project","projects")} in 2026.`
    : `No ${unit}s were recorded in the available history.`;
  const sparks = legend;
  const year = req.builds ? `Your busiest week was in ${month}.` : legend;
  const hourCaption = req.keptCount ? `The busiest hour for recent deploys was ${hourLabel(req.peakHour)}.` : "No recent deploys were available.";
  const embers = req.keptCount ? `${plural(req.failed,"deploy","deploys")} failed in the recent sample.` : hourCaption;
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
