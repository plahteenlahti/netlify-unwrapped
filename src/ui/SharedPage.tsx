import { useEffect, useState } from "react";
import type { YearStats } from "../data/types";
import type { SharedSky } from "../shared/api";
import type { SkyEngine } from "../sky/engine";
import { sparkModel, storyLayouts } from "../sky/layouts";
import { fmt, hh, hoursOf } from "../story/format";

function asStats(s: SharedSky): YearStats {
  const hours = s.hours.length === 24 ? s.hours : new Array(24).fill(0);
  const deploys: YearStats["kept"]["deploys"] = [];
  hours.forEach((c, h) => {
    for (let i = 0; i < Math.min(c, 200); i++) deploys.push({ at: deploys.length, failed: false, hour: h, weekday: 0 });
  });
  return {
    source: "netlify",
    firstName: s.firstName,
    teamName: "",
    timeZone: "UTC",
    generatedAt: Date.now(),
    currentWeek: 52,
    totals: { builds: s.sparks, buildMinutes: s.buildMinutes, projects: s.projects, projectsWithBuilds: s.projects, projectsStarted: 0 },
    weeks: s.weeks,
    weekBasis: "weekly",
    brightestWeek: { index: 0, count: 0 },
    quietStretch: { length: 0, start: 0 },
    activeWeeks: 0,
    kept: { count: deploys.length, days: 0, hours, weekdays: new Array(7).fill(0), peakHour: s.peakHour, peakWeekday: 0, failed: s.fallen, medianRecoveryMin: null, deploys },
    topProjects: [],
    topWords: [],
    notes: [],
  };
}

export function SharedPage({ engine, id, onHome }: { engine: SkyEngine; id: string; onHome: () => void }) {
  const [sky, setSky] = useState<SharedSky | null | "missing">(null);

  useEffect(() => {
    const ac = new AbortController();
    engine.setAurora(0.5);
    fetch(`/api/skies/${id}`, { signal: ac.signal })
      .then((r): Promise<SharedSky | "missing"> => (r.ok ? r.json() : Promise.resolve("missing")))
      .then((s) => {
        setSky(s);
        if (s === "missing") return;
        const st = asStats(s);
        const m = sparkModel(st);
        engine.setWeeks(st.weeks);
        engine.setLayouts((v) => storyLayouts(st, m, v).slice(1, 2));
        engine.setProgress(0);
        engine.setAurora(1);
        engine.setEmbers(0.3);
      })
      .catch(() => setSky("missing"));
    return () => {
      ac.abort();
      engine.setLayouts(null);
    };
  }, [engine, id]);

  return (
    <main className="landing">
      <header className="bar">
        <button className="mark link" onClick={onHome}>
          Fox Fires
        </button>
      </header>
      {sky === "missing" ? (
        <section className="landing-copy">
          <h1>This sky has faded</h1>
          <p className="lede">We could not find this shared year. See your own instead.</p>
          <div className="actions">
            <button className="primary" onClick={onHome}>
              See your own year
            </button>
          </div>
        </section>
      ) : sky ? (
        <section className="landing-copy shared">
          <p className="fact">{sky.firstName ? `${sky.firstName}'s 2026 on Netlify` : "A 2026 on Netlify"}</p>
          <h1>{sky.name}</h1>
          <p className="tale">{sky.legend}</p>
          <p className="fact">
            {fmt(sky.sparks)} sparks, {fmt(sky.projects)} projects, {hoursOf(sky.buildMinutes)} hours of building. Most often at {hh(sky.peakHour)}.
          </p>
          <div className="actions">
            <button className="primary" onClick={onHome}>
              See your own year
            </button>
          </div>
        </section>
      ) : null}
    </main>
  );
}
