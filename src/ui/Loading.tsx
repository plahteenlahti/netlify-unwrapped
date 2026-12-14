import { useEffect } from "react";
import type { Progress } from "../data/types";
import type { SkyEngine } from "../sky/engine";
import { plume } from "../sky/layouts";

const POOL = 1800;

export function Loading({ engine, progress, onCancel }: { engine: SkyEngine; progress: Progress | null; onCancel: () => void }) {
  useEffect(() => {
    engine.setAurora(0.35);
    engine.setPole(false);
    engine.setEmbers(1);
    engine.setLayouts((v) => [plume(v, POOL, 9)]);
    engine.setProgress(0);
    engine.setDrawCount(0);
    return () => engine.setDrawCount(null);
  }, [engine]);

  useEffect(() => {
    if (!progress) return;
    const built = progress.weeks.reduce((a, b) => a + b, 0);
    engine.setWeeks(progress.weeks);
    engine.setAurora(0.35 + 0.5 * progress.fraction);
    engine.setDrawCount(Math.min(POOL, Math.max(progress.fraction * POOL * 0.4, Math.sqrt(built) * 30)));
  }, [engine, progress]);

  return (
    <main className="loading">
      <header className="bar">
        <span className="mark">Unwrapped</span>
        <button className="link" onClick={onCancel}>
          Cancel
        </button>
      </header>
      <section className="caption" aria-live="polite">
        <p className="big">{Math.round((progress?.fraction ?? 0) * 100)}%</p>
        <p className="line">{progress?.label ?? "Asking Netlify for your year"}</p>
      </section>
    </main>
  );
}
