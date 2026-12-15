import { useMemo, type CSSProperties } from "react";
import type { YearStats } from "../data/types";
import { compareReplays, DEPLOY_CREDITS } from "../data/replay";
import type { DetailChapter } from "./RecapDetails";
import { fmt, hh, hoursOf, plural, weekDate, weekday } from "./format";

export const cards = [
  { id: "cover", title: "Your year on Netlify" },
  { id: "activity", title: "Build activity" },
  { id: "peak", title: "Your busiest week" },
  { id: "projects", title: "Your top project" },
  { id: "deploys", title: "Deploy timing" },
  { id: "credits", title: "Credit savings" },
  { id: "share", title: "Share your year" },
] as const;
export type CardId = (typeof cards)[number]["id"];

export function RecapCard({
  id,
  stats,
  open,
}: {
  id: Exclude<CardId, "cover" | "share">;
  stats: YearStats;
  open: (chapter: DetailChapter) => void;
}) {
  const best = useMemo(
    () => id === "credits" ? compareReplays(stats.kept.publishes).best : undefined,
    [id, stats.kept.publishes],
  );
  const unit = stats.weekBasis === "deploys" ? "deploy" : "build";
  const { totals, brightestWeek, kept } = stats;
  const top = stats.topProjects[0];
  const count = totals.builds;
  const hours = hoursOf(totals.buildMinutes);
  const peak = brightestWeek.count > 0;
  let metric: string;
  let headline: string;
  let note: string;
  let action: string;
  switch (id) {
    case "activity":
      metric = fmt(count);
      headline = `${unit}${count === 1 ? "" : "s"} across ${plural(totals.projectsWithBuilds, "project")}.`;
      note =
        unit === "deploy"
          ? "From the deploy records available for 2026."
          : `Netlify spent ${hours} ${hours === "1" ? "hour" : "hours"} building them.`;
      action = "Explore activity";
      break;
    case "peak":
      metric = peak ? weekDate(brightestWeek.index) : "No activity";
      headline = peak ? "Your busiest week began here." : `No weekly ${unit}s to compare yet.`;
      note = peak
        ? `${plural(brightestWeek.count, unit)} that week. ${stats.weekBasis === "monthly" ? "Weekly counts are estimated from monthly totals." : ""}`
        : "";
      action = "See weekly counts";
      break;
    case "projects":
      metric = top?.name ?? "No projects";
      headline = top ? `had the most ${unit}s.` : `No projects with recorded ${unit}s.`;
      note = top ? `${plural(top.builds, unit)} out of ${fmt(count)} across the team.` : "";
      action = "See project ranking";
      break;
    case "deploys":
      metric = kept.count ? hh(kept.peakHour) : "No deploys";
      headline = kept.count ? "Your busiest hour for deploys." : "No recent deploys to compare.";
      note = kept.count
        ? `${weekday(kept.peakWeekday)} was your busiest day. Based on ${plural(kept.count, "recent deploy")} in ${stats.timeZone}.`
        : "";
      action = "See deploy history";
      break;
    case "credits":
      metric = best ? fmt(best.avoided * DEPLOY_CREDITS) : "—";
      headline = best ? "credits you could have saved." : "No saving to estimate.";
      note = best
        ? `On ${best.project}, grouping related releases within ${plural(best.minutes, "minute")} could have avoided ${plural(best.avoided, "production deploy")} in this sample.`
        : "There were no closely spaced production deploys to group in this sample.";
      action = "Open release replay";
      break;
  }
  return (
    <article className={`recap-card fact-card fact-${id}`}>
      <div className="recap-art" aria-hidden="true">
        {id === "credits" && (
          <div className="credit-press">
            {[2, 1, 0].map((n) => (
              <i key={n} style={{ "--layer": n } as CSSProperties}>
                <span>{DEPLOY_CREDITS}</span>
              </i>
            ))}
          </div>
        )}
      </div>
      <div className="fact-copy">
        <h1 className={`recap-metric ${metric.length > 14 ? "long-metric" : ""}`} tabIndex={-1}>
          {metric}
          <span className="fact-headline">{headline}</span>
        </h1>
        {id === "peak" && peak && (
          <div className="peak-strip" aria-hidden="true">
            {stats.weeks.slice(0, stats.currentWeek + 1).map((w, i) => (
              <i
                key={i}
                data-peak={i === brightestWeek.index}
                style={{ height: (w > 0 ? Math.max(2, (100 * w) / brightestWeek.count) : 0) + "%" }}
              />
            ))}
          </div>
        )}
        {note && <p className="fact-note">{note}</p>}
        <button className="detail-link" onClick={() => open(id === "peak" ? "activity" : id)}>
          {action} <span aria-hidden="true">↗</span>
        </button>
      </div>
    </article>
  );
}
