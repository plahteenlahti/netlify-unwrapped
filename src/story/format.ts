import { WEEKDAYS } from "../shared/legend-template";

const nf = new Intl.NumberFormat("en-GB");
export const fmt = (n: number) => nf.format(Math.round(n));

export const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;

export const weekday = (d: number) => WEEKDAYS[d] ?? "";

export function weekDate(index: number) {
  const d = new Date(2026, 0, 1 + index * 7);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long" });
}

export function hoursOf(minutes: number) {
  const h = minutes / 60;
  return h >= 10 ? fmt(h) : h.toFixed(1).replace(/\.0$/, "");
}

export const plural = (n: number, one: string, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`;
