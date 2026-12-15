import type { YearStats } from "../data/types";
import type { Gallery } from "../shared/api";
import { farRidge, nearRidge, poleStar, skyHalfWidth, tailTip, type View } from "./world";

export const MAX_SPARKS = 9000;
export const SCENES = ["sparks", "year", "hour", "fells", "embers", "replay", "legend", "share"] as const;
export type SceneId = (typeof SCENES)[number];

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(r: () => number) {
  return Math.sqrt(-2 * Math.log(Math.max(r(), 1e-9))) * Math.cos(2 * Math.PI * r());
}

function apportion(counts: number[], total: number): number[] {
  const sum = counts.reduce((a, b) => a + b, 0);
  if (sum <= 0 || total <= 0) return counts.map(() => 0);
  const raw = counts.map((c) => (c / sum) * total);
  const out = raw.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  raw
    .map((v, i) => [v - Math.floor(v), i] as const)
    .sort((a, b) => b[0] - a[0])
    .forEach(([, i]) => {
      if (left > 0) {
        out[i]++;
        left--;
      }
    });
  return out;
}

export type SparkModel = {
  n: number;
  /** Builds per spark. */
  per: number;
  week: Int16Array;
  /** Hour for kept sparks, -1 for the rest. */
  hour: Int8Array;
  failed: Uint8Array;
  /** 0..4 for top projects, -1 otherwise. */
  project: Int8Array;
  keptSparks: number;
};

export function sparkModel(stats: YearStats): SparkModel {
  const builds = Math.max(stats.totals.builds, 0);
  const n = Math.min(builds, MAX_SPARKS);
  const per = n ? builds / n : 1;
  const r = rng(7 + n);
  const perWeek = apportion(stats.weeks, n);
  const week = new Int16Array(n);
  let k = 0;
  perWeek.forEach((c, w) => {
    for (let j = 0; j < c; j++) week[k++] = w;
  });
  const hour = new Int8Array(n).fill(-1);
  const failed = new Uint8Array(n);
  const kept = [...stats.kept.deploys].sort((a, b) => a.at - b.at);
  const keptSparks = Math.min(n, Math.round(kept.length / per));
  for (let i = 0; i < keptSparks; i++) {
    const d = kept[Math.min(kept.length - 1, Math.floor((i / keptSparks) * kept.length))];
    const s = n - keptSparks + i;
    hour[s] = d.hour;
    failed[s] = d.failed ? 1 : 0;
  }
  const project = new Int8Array(n).fill(-1);
  const top = stats.topProjects.slice(0, 5);
  const shares = [...top.map((p) => p.builds), Math.max(0, builds - top.reduce((a, p) => a + p.builds, 0))];
  const assigned = apportion(shares, n);
  const pool: number[] = [];
  assigned.forEach((c, i) => {
    for (let j = 0; j < c; j++) pool.push(i < top.length ? i : -1);
  });
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  for (let i = 0; i < n; i++) project[i] = pool[i] ?? -1;
  return { n, per, week, hour, failed, project, keptSparks };
}

const band = (v: View, x: number) => v.auroraBase + 0.075 * Math.sin(x * 0.8);

function faintStar(v: View, r: () => number, out: Float32Array, i: number) {
  const x = (r() * 2 - 1) * v.aspect;
  const lo = farRidge(v, x) + 0.06;
  out.set([x, lo + r() * (0.98 - lo), 0.06 + r() * 0.08, 0], i * 4);
}

export function plume(v: View, n: number, seed = 3, order?: (i: number) => number) {
  const out = new Float32Array(n * 4);
  const r = rng(seed);
  const T = tailTip(v);
  const sx = v.portrait ? v.aspect * 1.1 : Math.min(v.aspect, 1.9) * 0.95;
  const sy = v.portrait ? 0.85 : 1.05;
  const c1 = { x: T.x + 0.05 * sx, y: T.y + 0.25 * sy };
  const c2 = { x: T.x - 0.4 * sx, y: T.y + 0.75 * sy };
  const c3 = { x: T.x - 1.05 * sx, y: T.y + 1.0 * sy };
  for (let i = 0; i < n; i++) {
    const s = order ? order(i) : r();
    const it = 1 - s;
    const x = it ** 3 * T.x + 3 * it * it * s * c1.x + 3 * it * s * s * c2.x + s ** 3 * c3.x;
    const y = it ** 3 * T.y + 3 * it * it * s * c1.y + 3 * it * s * s * c2.y + s ** 3 * c3.y;
    const spread = 0.012 + 0.2 * s ** 1.2;
    out.set([x + gauss(r) * spread, y + gauss(r) * spread * 0.8, 0.95 - 0.55 * s, 0], i * 4);
  }
  return out;
}

export function storyLayouts(stats: YearStats, m: SparkModel, v: View): Float32Array[] {
  const { n } = m;
  const W = skyHalfWidth(v);
  const r = rng(11);

  const sparks = plume(v, n, 5, (i) => Math.min(1, Math.max(0, 1 - (i + 0.5) / n + (r() - 0.5) * 0.08)));

  const year = new Float32Array(n * 4);
  const counts = new Array(53).fill(0);
  for (let i = 0; i < n; i++) counts[m.week[i]]++;
  const max = Math.max(1, ...counts);
  const colW = (2 * W) / 53;
  const top = 0.95;
  const seen = new Array(53).fill(0);
  for (let i = 0; i < n; i++) {
    const w = m.week[i];
    const x0 = -W + colW * (w + 0.5);
    const y0 = yearBaseline(v, x0);
    const h = (counts[w] / max) * (top - y0);
    const k = seen[w]++;
    const t = (k + r()) / counts[w];
    year.set([x0 + gauss(r) * colW * 0.2, y0 + t * h, 0.55 + 0.45 * (1 - t) ** 1.4, 0], i * 4);
  }

  const hour = new Float32Array(n * 4);
  const P = poleStar(v);
  const r0 = v.portrait ? 0.08 : 0.1;
  const rmax = Math.min(v.portrait ? 0.36 : 0.44, v.aspect * 0.82);
  const hc = new Array(24).fill(0);
  for (let i = 0; i < n; i++) if (m.hour[i] >= 0) hc[m.hour[i]]++;
  const hmax = Math.max(1, ...hc);
  const hs = new Array(24).fill(0);
  for (let i = 0; i < n; i++) {
    const h = m.hour[i];
    if (h < 0) {
      faintStar(v, r, hour, i);
      continue;
    }
    const k = hs[h]++;
    const rad = r0 + ((k + r()) / hc[h]) * (hc[h] / hmax) * (rmax - r0);
    const a = Math.PI / 2 - ((h + 0.5 + gauss(r) * 0.13) / 24) * Math.PI * 2;
    hour.set([P.x + Math.cos(a) * rad, P.y + Math.sin(a) * rad, 0.85, 0], i * 4);
  }

  const fells = new Float32Array(n * 4);
  const peaks = fellPeaks(stats, v);
  for (let i = 0; i < n; i++) {
    const pk = m.project[i] >= 0 ? peaks[m.project[i]] : undefined;
    if (!pk) {
      faintStar(v, r, fells, i);
      continue;
    }
    const u = r() * 2 - 1;
    const prof = Math.max(0, 1 - u * u) ** 0.85;
    const t = Math.sqrt(r());
    fells.set([pk.x + u * pk.w, pk.base + t * pk.h * prof, 0.25 + 0.7 * t ** 3, 0], i * 4);
  }

  const embers = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    if (m.failed[i]) {
      const x = (r() * 2 - 1) * v.aspect * 0.92;
      const ny = nearRidge(v, x);
      embers.set([x, ny - 0.03 - r() ** 1.6 * (ny + 0.93), 1, 1], i * 4);
    } else {
      const x = (r() * 2 - 1) * v.aspect;
      const dy = -Math.log(Math.max(r(), 1e-6)) * 0.1;
      embers.set([x, band(v, x) + dy, 0.18 + 0.25 * Math.exp(-dy * 8), 0], i * 4);
    }
  }

  const legend = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = (r() * 2 - 1) * v.aspect;
    const dy = -Math.log(Math.max(r(), 1e-6)) * (v.portrait ? 0.14 : 0.11);
    legend.set([x, band(v, x) + dy - 0.01, 0.2 + 0.55 * Math.exp(-dy * 7), 0], i * 4);
  }

  const share = new Float32Array(n * 4);
  const S = shareStar(v);
  const dim = Math.min(1, 300 / Math.max(n, 1));
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = -Math.log(Math.max(r(), 1e-6)) * 0.028;
    share.set([S.x + Math.cos(a) * d, S.y + Math.sin(a) * d, 0.08 + 0.5 * dim, 0], i * 4);
  }

  return [sparks, year, hour, fells, embers, legend, legend, share];
}

export function yearBaseline(v: View, x: number) {
  return v.horizon + (v.portrait ? 0.36 : 0.33) + 0.02 * Math.sin(x * 1.3);
}

export function shareStar(v: View) {
  return { x: 0, y: v.portrait ? 0.62 : 0.52 };
}

export function fellPeaks(stats: YearStats, v: View) {
  const top = stats.topProjects.slice(0, 5);
  const W = skyHalfWidth(v) * 0.85;
  const max = Math.max(1, ...top.map((p) => p.builds));
  const slots = [2, 1, 3, 0, 4];
  const k = top.length;
  const base = v.horizon + (v.portrait ? 0.34 : 0.32);
  const hp = 0.95 - base - 0.05;
  return top.map((p, i) => {
    const slot = k === 5 ? slots[i] : [Math.floor(k / 2), Math.floor(k / 2) - 1, Math.floor(k / 2) + 1, Math.floor(k / 2) - 2][i] ?? i;
    const x = k === 1 ? 0 : -W + (2 * W * (slot + 0.5)) / Math.max(k, 1);
    return { name: p.name, builds: p.builds, x, base, h: Math.max(0.06, (p.builds / max) * hp), w: Math.min(0.34, ((2 * W) / Math.max(k, 1)) * 0.55) };
  });
}

export function galleryLayout(g: Gallery, v: View): Float32Array {
  const n = g.skies.length;
  const out = new Float32Array(Math.max(n, 1) * 4);
  g.skies.forEach((s, i) => {
    let h = 2166136261;
    for (const ch of s.id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    const r = rng(h);
    const x = (r() * 2 - 1) * v.aspect * 0.95;
    const lo = farRidge(v, x) + 0.08;
    out.set([x, lo + r() * (0.96 - lo), Math.min(1, 0.35 + Math.log10(1 + s.sparks) / 5), 0], i * 4);
  });
  return out;
}
