import { useEffect, useMemo, useState } from "react";
import type { YearStats } from "../data/types";
import type { SkyEngine } from "../sky/engine";
import { fellPeaks, yearBaseline } from "../sky/layouts";
import { poleStar, skyHalfWidth, toScreen, type View } from "../sky/world";
import { fmt, hh } from "./format";

const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

type Label = { key: string; scene: number; left: number; top: number; text: string; strong?: boolean; align?: "c" | "l" | "r" };

export function SceneLabels({ engine, stats, pos }: { engine: SkyEngine; stats: YearStats; pos: number }) {
  const [view, setView] = useState<View>(engine.view);
  useEffect(() => engine.onResize(setView), [engine]);

  const labels = useMemo(() => {
    const v = view;
    const out: Label[] = [];
    const W = skyHalfWidth(v);
    const colW = (2 * W) / 53;
    MONTHS.forEach((m, i) => {
      const day = Math.round((Date.UTC(2026, i, 1) - Date.UTC(2026, 0, 1)) / 864e5);
      const x = -W + colW * (day / 7 + 0.5);
      const p = toScreen(v, x, yearBaseline(v, x) - 0.035);
      out.push({ key: `m${i}`, scene: 1, ...p, text: m });
    });
    const P = poleStar(v);
    const rr = Math.min(v.portrait ? 0.36 : 0.44, v.aspect * 0.82) + 0.05;
    [0, 6, 12, 18].forEach((h) => {
      const a = Math.PI / 2 - (h / 24) * Math.PI * 2;
      const p = toScreen(v, P.x + Math.cos(a) * rr, P.y + Math.sin(a) * rr);
      out.push({ key: `h${h}`, scene: 2, ...p, text: hh(h), strong: h === stats.kept.peakHour });
    });
    if (stats.kept.count > 0 && ![0, 6, 12, 18].includes(stats.kept.peakHour)) {
      const h = stats.kept.peakHour;
      const a = Math.PI / 2 - ((h + 0.5) / 24) * Math.PI * 2;
      const p = toScreen(v, P.x + Math.cos(a) * rr, P.y + Math.sin(a) * rr);
      out.push({ key: "peak", scene: 2, ...p, text: hh(h), strong: true });
    }
    fellPeaks(stats, v).forEach((pk, i) => {
      const p = toScreen(v, pk.x, pk.base - 0.04);
      if (i === 0 || !v.portrait) out.push({ key: `p${i}`, scene: 3, ...p, text: pk.name, strong: i === 0 });
      const q = toScreen(v, pk.x, pk.base + pk.h + 0.04);
      out.push({ key: `pc${i}`, scene: 3, ...q, text: fmt(pk.builds) });
    });
    return out;
  }, [view, stats]);

  return (
    <div className="labels" aria-hidden="true">
      {labels.map((l) => {
        const o = Math.max(0, 1 - Math.abs(pos - l.scene) * 2.5);
        if (o <= 0) return null;
        return (
          <span key={l.key} className={l.strong ? "lbl strong" : "lbl"} style={{ left: l.left, top: Math.max(l.top, 72), opacity: o }}>
            {l.text}
          </span>
        );
      })}
    </div>
  );
}
