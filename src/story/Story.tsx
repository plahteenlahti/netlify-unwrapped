import { useEffect, useMemo, useRef, useState } from "react";
import type { YearStats } from "../data/types";
import type { Legend } from "../shared/api";
import type { SkyEngine } from "../sky/engine";
import { SCENES, sparkModel, storyLayouts } from "../sky/layouts";
import { fmt, hh, hoursOf, plural, weekDate, weekday } from "./format";
import { fetchLegend, localLegend } from "./request";
import { SceneLabels } from "./SceneLabels";
import { ShareScene } from "./ShareScene";

const AURORA = [0.5, 0.22, 0.18, 0.2, 0.3, 1, 0.7];
const NAMES = ["Sparks", "The year", "The hour", "The fells", "Embers", "The legend", "Share"];

export function Story(props: { engine: SkyEngine; stats: YearStats; onExit: () => void; onSignIn: () => void }) {
  const { engine, stats } = props;
  const scroller = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(() => {
    const s = Number(new URLSearchParams(location.search).get("scene"));
    return Number.isFinite(s) ? s : 0;
  });
  const [legend, setLegend] = useState<Legend>(() => localLegend(stats));
  const [token, setToken] = useState<string | null>(null);
  const [legendState, setLegendState] = useState<"loading" | "ai" | "template">("loading");
  const model = useMemo(() => sparkModel(stats), [stats]);
  const demo = stats.source === "demo";

  useEffect(() => {
    engine.setWeeks(stats.weeks);
    engine.setLayouts((v) => storyLayouts(stats, model, v));
    engine.setDrawCount(null);
    return () => {
      engine.setLayouts(null);
      engine.setPole(false);
    };
  }, [engine, stats, model]);

  useEffect(() => {
    const ac = new AbortController();
    setLegendState("loading");
    fetchLegend(stats, ac.signal).then((r) => {
      if (ac.signal.aborted) return;
      if (r) {
        setLegend(r.legend);
        setToken(r.token);
        setLegendState(r.source);
      } else setLegendState("template");
    });
    return () => ac.abort();
  }, [stats]);

  useEffect(() => {
    const el = scroller.current!;
    const initial = Number(new URLSearchParams(location.search).get("scene"));
    if (initial > 0) el.scrollTop = initial * el.clientHeight;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setPos(el.scrollTop / Math.max(el.clientHeight, 1)));
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      el.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    engine.setProgress(pos);
    const i = Math.min(SCENES.length - 1, Math.round(pos));
    engine.setAurora(AURORA[i]);
    engine.setPole(i === 2);
    engine.setEmbers(i === 0 ? 1 : 0.15);
  }, [engine, pos]);

  useEffect(() => {
    document.body.dataset.scene = String(Math.round(pos));
  }, [pos]);
  useEffect(() => () => void delete document.body.dataset.scene, []);

  const jump = (i: number) => {
    const el = scroller.current!;
    el.scrollTo({ top: i * el.clientHeight, behavior: engine.reduce ? "auto" : "smooth" });
  };

  const t = stats.totals;
  const k = stats.kept;
  const top = stats.topProjects[0];
  const keptNote =
    k.count > 0
      ? `Based on the ${plural(k.count, "deploy")} Netlify keeps from the last ${plural(k.days, "day")}.`
      : "Netlify keeps no recent deploys for this team.";
  const active = Math.round(pos);

  return (
    <>
      <SceneLabels engine={engine} stats={stats} pos={pos} />
      <header className="bar fixed">
        <span className="mark">Unwrapped</span>
        <span className="who">{demo ? "Demo year" : stats.teamName}</span>
        <button className="link" onClick={props.onExit}>
          {demo ? "Exit demo" : "Sign out"}
        </button>
      </header>
      <nav className="rail" aria-label="Scenes">
        {NAMES.map((n, i) => (
          <button key={n} className={i === active ? "tick on" : "tick"} aria-label={n} aria-current={i === active ? "step" : undefined} onClick={() => jump(i)} />
        ))}
      </nav>
      <div className="story" ref={scroller}>
        <section className="scene" aria-label="Sparks">
          <div className="caption">
            <p className="big">{fmt(t.builds)} builds</p>
            <p className="line">{legend.captions.sparks}</p>
            <p className="fact">
              {plural(t.projectsWithBuilds || t.projects, "project")}, {hoursOf(t.buildMinutes)} hours of build time.
              {model.per > 1.05 ? ` One spark stands for ${model.per.toFixed(1)} builds.` : ""}
            </p>
          </div>
        </section>
        <section className="scene" aria-label="The year">
          <div className="caption">
            <p className="big">{fmt(stats.brightestWeek.count)} in a week</p>
            <p className="line">{legend.captions.year}</p>
            <p className="fact">
              Your busiest week started {weekDate(stats.brightestWeek.index)}. You built in {stats.activeWeeks} of {stats.currentWeek + 1} weeks.
              {stats.quietStretch.length > 1 ? ` Longest break: ${stats.quietStretch.length} weeks from ${weekDate(stats.quietStretch.start)}.` : ""}
              {stats.weekBasis === "monthly" ? " Weekly bars are spread from monthly totals." : ""}
            </p>
          </div>
        </section>
        <section className="scene" aria-label="The hour">
          <div className="caption">
            <p className="big">{k.count ? hh(k.peakHour) : "Quiet"}</p>
            <p className="line">{k.count ? legend.captions.hour : "No recent deploys to read the hour from."}</p>
            <p className="fact">
              {k.count ? `${weekday(k.peakWeekday)} was your busiest day. ` : ""}
              {keptNote}
            </p>
          </div>
        </section>
        <section className="scene" aria-label="The fells">
          <div className="caption">
            <p className="big">{top ? top.name : "No projects yet"}</p>
            <p className="line">{top ? `was your biggest project, with ${plural(top.builds, "build")}.` : "Build something and a peak rises here."}</p>
            <p className="fact">
              {t.projectsStarted > 0 ? `You started ${plural(t.projectsStarted, "new project")} in 2026.` : "No new projects in 2026."}
            </p>
          </div>
        </section>
        <section className="scene" aria-label="Embers">
          <div className="caption">
            <p className="big">{k.failed ? `${fmt(k.failed)} failed` : "Zero failed"}</p>
            <p className="line">{legend.captions.embers}</p>
            <p className="fact">
              {k.medianRecoveryMin != null ? `Median time from a failed deploy to a good one: ${plural(k.medianRecoveryMin, "minute")}. ` : ""}
              {keptNote}
            </p>
          </div>
        </section>
        <section className="scene" aria-label="The legend">
          <div className="caption legend">
            <p className={legendState === "loading" ? "name pending" : "name"}>{legend.name}</p>
            <p className="tale">{legend.legend}</p>
            {legend.wordLine && <p className="fact">{legend.wordLine}</p>}
          </div>
        </section>
        <section className="scene" aria-label="Share">
          <ShareScene engine={engine} stats={stats} legend={legend} token={token} legendState={legendState} onSignIn={props.onSignIn} onExit={props.onExit} />
        </section>
      </div>
    </>
  );
}
