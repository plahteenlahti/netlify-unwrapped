import { useEffect, useRef, useState } from "react";
import type { Progress } from "../data/types";

const stageLabel: Record<Progress["phase"], string> = {
  user: "Checking your account",
  teams: "Finding your teams",
  projects: "Counting your projects",
  weeks: "Reading build history",
  deploys: "Reading recent deploys",
  done: "Your review is ready",
};

export function Loading({
  progress,
  ready,
  onComplete,
  onCancel,
}: {
  progress: Progress | null;
  ready: boolean;
  onComplete: () => void;
  onCancel: () => void;
}) {
  const [percent, setPercent] = useState(0);
  const value = useRef(0);
  const max = useRef(0);
  const target = ready ? 100 : Math.min(99, Math.floor(100 * (progress?.fraction ?? 0)));
  useEffect(() => {
    max.current = Math.max(max.current, target);
    const from = value.current;
    const to = max.current;
    const start = performance.now();
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    function tick(now: number) {
      const t = media.matches || document.hidden ? 1 : Math.max(0, Math.min(1, (now - start) / 300));
      value.current = from + (to - from) * (1 - (1 - t) ** 2);
      const next = Math.floor(value.current);
      setPercent((previous) => Math.max(previous, next));
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    tick(start);
    return () => cancelAnimationFrame(frame);
  }, [target]);
  useEffect(() => {
    if (ready && percent === 100) {
      const timer = setTimeout(onComplete, 90);
      return () => clearTimeout(timer);
    }
  }, [percent, ready, onComplete]);
  return (
    <main className="landing service-screen">
      <header className="bar">
        <span className="mark">Unwrapped</span>
        <button className="link" onClick={onCancel}>
          Cancel
        </button>
      </header>
      <section className="landing-copy">
        <h1>Loading your review</h1>
        <span className="load-count" aria-hidden="true">
          {percent}%
        </span>
        <progress aria-label="Review progress" value={percent} max={100} />
        <p>{progress?.label ?? "Connecting to Netlify"}</p>
        <span className="screen-reader-only" role="status">
          {progress ? stageLabel[progress.phase] : "Connecting to Netlify"}
        </span>
      </section>
    </main>
  );
}
