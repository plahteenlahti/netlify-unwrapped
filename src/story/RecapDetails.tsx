import type { YearStats } from "../data/types";
import type { ReplayAdvice } from "../shared/api";
import { fmt, hh, hoursOf, plural, weekDate, weekday } from "./format";
import { WeeklyChart } from "./WeeklyChart";
import { ReleaseReplay } from "./ReleaseReplay";

export type DetailChapter = "activity" | "projects" | "deploys" | "credits";

export function RecapDetails(props: {
  stats: YearStats;
  chapter: DetailChapter;
  netlifyToken: string | null;
  advice?: ReplayAdvice;
}) {
  const { stats, chapter } = props;
  const t = stats.totals;
  const k = stats.kept;
  const demo = stats.source === "demo";
  const unit = stats.weekBasis === "deploys" ? "deploy" : "build";
  const dates = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    timeZone: stats.timeZone,
  });
  const active = t.projectsWithBuilds;
  return (
    <>
      {chapter === "activity" && (
        <section className="print-chapter paper">
          <div className="chapter-intro">
            <h2>
              Build <em>activity.</em>
            </h2>
            <p className="report-number">
              {fmt(t.builds)} <span>{t.builds === 1 ? unit : unit + "s"}</span>
            </p>
            <p>
              {t.builds
                ? `Your busiest week began ${weekDate(stats.brightestWeek.index)}, with ${plural(stats.brightestWeek.count, unit)}.`
                : `No ${unit}s were recorded in the available history.`}
            </p>
            <p className="method-note">
              {unit === "deploy"
                ? "Build history was unavailable. These counts use recent deploy records."
                : `${hoursOf(t.buildMinutes)} hours of build time across ${plural(active, "project")}.`}
              {stats.weekBasis === "monthly" && " Weekly counts are estimates based on monthly totals."}
            </p>
          </div>
          <div>
            <WeeklyChart stats={stats} />
            {!demo && stats.notes.length > 0 && (
              <details className="coverage">
                <summary>About these counts</summary>
                <ul>
                  {stats.notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        </section>
      )}
      {chapter === "projects" && (
        <section className="print-chapter pine">
          <div className="chapter-intro">
            <h2>Projects.</h2>
            <p>
              {plural(active, "project")} with {unit}s this year.
            </p>
            <p className="method-note">{plural(t.projectsStarted, "project")} created in 2026.</p>
          </div>
          <div className="project-list">
            <h3>Most {unit}s by project</h3>
            {stats.topProjects.length ? (
              <ol>
                {stats.topProjects.map((p, i) => (
                  <li key={i}>
                    <span>{p.name}</span>
                    <b>{fmt(p.builds)}</b>
                    <i
                      aria-hidden="true"
                      style={{ width: (100 * p.builds) / stats.topProjects[0].builds + "%" }}
                    />
                  </li>
                ))}
              </ol>
            ) : (
              <p>No projects with recorded {unit}s.</p>
            )}
          </div>
        </section>
      )}
      {chapter === "deploys" && (
        <section className="print-chapter paper">
          <div className="chapter-intro">
            <h2>Deploys.</h2>
            <p>
              {k.count
                ? `The busiest hour for deploys was ${hh(k.peakHour)} (${stats.timeZone}). ${weekday(k.peakWeekday)} was the busiest day.`
                : "No recent deploys were available."}
            </p>
            {k.oldestAt !== null && (
              <p className="method-note">
                {plural(k.count, "deploy")} in the sample · {dates.format(k.oldestAt)}–
                {dates.format(stats.generatedAt)}.
              </p>
            )}
          </div>
          {k.count > 0 && (
            <div className="deploy-panel">
              <h3>Deploys by day</h3>
              <dl className="day-bars">
                {k.weekdays.map((n, i) => (
                  <div key={i}>
                    <dt>{weekday(i).slice(0, 3)}</dt>
                    <dd>
                      <i
                        aria-hidden="true"
                        style={{ height: (100 * n) / Math.max(...k.weekdays, 1) + "%" }}
                      />
                      <b>{fmt(n)}</b>
                    </dd>
                  </div>
                ))}
              </dl>
              <p>
                {k.failed ? `${plural(k.failed, "deploy")} failed.` : "None of these deploys failed."}{" "}
                {k.medianRecoveryMin != null &&
                  `Median time to the next successful deploy on the same project was ${plural(k.medianRecoveryMin, "minute")}.`}
              </p>
            </div>
          )}
        </section>
      )}
      {chapter === "credits" && (
        <section>
          <ReleaseReplay stats={stats} netlifyToken={props.netlifyToken} advice={props.advice} />
        </section>
      )}
    </>
  );
}
