import { useMemo, useState } from "react";
import type { YearStats } from "../data/types";
import { DEPLOY_CREDITS, WINDOWS, compareReplays, type Publish } from "../data/replay";
import type { ReplayAdvice } from "../shared/api";
import { AgentReview } from "./AgentReview";
import { fmt, plural } from "./format";

const pricing = "https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/how-credits-work/";

function ReleaseTrail({ example }: { example: Publish[] }) {
  // Position starts by publish time. Coincident publishes share the same starting point.
  const from = example[0].at;
  const span = example[example.length - 1].at - from;
  const positions = [...new Set(example.map(p => 12 + Math.round(300 * (p.at - from) / Math.max(1, span))))];
  return <svg className="release-trail" viewBox="0 0 350 60" aria-hidden="true">
    {positions.map(x => <g key={x}>
      <path d={`M${x} 8 C ${x} 46, 294 24, 335 52`} />
      <circle cx={x} cy="8" r="4" />
    </g>)}
    <path className="trail-star" d="m335 40 3 8 9 4-9 3-3 5-3-5-8-3 8-4z" />
  </svg>;
}

export function ReleaseReplay({ stats, netlifyToken, advice }: { stats: YearStats; netlifyToken: string | null; advice?: ReplayAdvice }) {
  const { publishes, days } = stats.kept;
  const { windows, best } = useMemo(() => compareReplays(publishes), [publishes]);
  const [picked, setPicked] = useState<number>();
  const minutes = picked ?? best?.minutes ?? 30;
  const selected = windows[WINDOWS.findIndex(w => w === minutes)];
  const leader = selected.ranked[0];
  const example = leader?.example ?? [];
  const first = example[0];
  const last = example.at(-1);
  const hasAdvice = advice && best && advice.minutes === best.minutes && advice.avoided === best.avoided;
  const date = first && new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", timeZone: stats.timeZone }).format(first.at);

  return (
    <div className="replay-wrap">
      <article className="replay">
        <header className="replay-title"><h2>Credit <em>savings.</em></h2></header>
        <div className="replay-grid">
          <div className="replay-pick">
            <h3>{best ? "Biggest potential saving" : "Your release pattern"}</h3>
            {best ? <>
              <div className="credit-total">{fmt(best.avoided * DEPLOY_CREDITS)} <span>credits</span></div>
              <p className="pick-proposal">Group related releases on <strong>{best.project}</strong> within {best.minutes} minutes.</p>
              <p className="pick-evidence">Across {plural(best.groups, "release group")}, that could have avoided {plural(best.avoided, "production deploy")} at {DEPLOY_CREDITS} credits each.</p>
              <div className="replay-advice">
                <h4>{hasAdvice ? (stats.source === "demo" ? "AI Gateway recommendation · cached demo" : "AI Gateway recommendation") : "What to try"}</h4>
                <p className="analysis-cost">We cover the AI analysis. Your team pays zero Netlify credits.</p>
                <p>{hasAdvice ? advice.action : "Check the changes in those releases. If they belong together, review them in one Deploy Preview and publish once. Keep urgent fixes separate."}</p>
              </div>
            </> : <p className="pick-proposal">{publishes.length ? "In this sample, every production deploy was at least an hour apart from the next one on the same project." : "There are no confirmed production deploys in this sample to compare."}</p>}
          </div>
          <div className="replay-lab">
            <h3>Compare release windows</h3>
            <div className="windows" role="group" aria-label="Maximum release delay">
              {WINDOWS.map(n => <button key={n} aria-pressed={minutes === n} onClick={() => setPicked(n)}>{n} min</button>)}
            </div>
            <div aria-live="polite">
              <p className="rank-label">{selected.ranked.length > 3 ? "Potential savings by project" : "Potential credits saved by project"}</p>
              <ul className="rank-list">
                {selected.ranked.slice(0, 3).map(p => <li key={p.project}>
                  <span>{p.project}</span><b>{fmt(p.avoided * DEPLOY_CREDITS)}</b>
                  <i aria-hidden="true" style={{ width: `${100 * p.avoided / Math.max(1, best?.avoided ?? 0)}%` }} />
                </li>)}
              </ul>
              <p className="rank-total">All sampled projects <strong>{fmt(selected.credits)} credits</strong></p>
              {first && last && <>
                <div className="group-heading"><strong>{first.project}</strong><time>{date}</time></div>
                <ReleaseTrail example={example} />
                <p className="group-note">{plural(example.length, "deploy")} in {plural(Math.ceil((last.at - first.at) / 60_000), "minute")} → one production deploy</p>
              </>}
            </div>
            <AgentReview example={example} demo={stats.source === "demo"} token={netlifyToken} />
          </div>
        </div>
        <p className="replay-source">{stats.source === "demo" ? "Demo sample" : "Recent deploy history"} · {plural(publishes.length, "production deploy")}{days ? ` over ${plural(days, "day")}` : ""}. Estimates cover deploy charges on credit-based plans. <a href={pricing} target="_blank" rel="noreferrer">Pricing ↗</a></p>
      </article>
    </div>
  );
}
