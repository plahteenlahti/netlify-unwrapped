import { useState } from "react";
import type { YearStats } from "../data/types";
import type { Legend } from "../shared/api";
import type { SkyEngine } from "../sky/engine";
import { makePoster } from "../sky/poster";
import { fmt } from "./format";

type State = { kind: "idle" } | { kind: "busy" } | { kind: "done"; id: string; poster: string } | { kind: "error"; message: string };

export function ShareScene(props: {
  engine: SkyEngine;
  stats: YearStats;
  legend: Legend;
  token: string | null;
  legendState: "loading" | "ai" | "template";
  onSignIn: () => void;
  onExit: () => void;
}) {
  const { stats, legend } = props;
  const [state, setState] = useState<State>({ kind: "idle" });
  const [withName, setWithName] = useState(false);
  const [copied, setCopied] = useState(false);
  const demo = stats.source === "demo";
  const link = state.kind === "done" ? `${location.origin}/sky/${state.id}` : "";

  const share = async () => {
    if (!props.token) return;
    setState({ kind: "busy" });
    try {
      const who = withName ? stats.firstName : null;
      const poster = await makePoster(props.engine, 5, {
        name: legend.name,
        line: `${fmt(stats.totals.builds)} sparks, ${fmt(stats.totals.projectsWithBuilds || stats.totals.projects)} projects`,
        who,
      });
      props.engine.setProgress(6);
      const res = await fetch("/api/skies", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: props.token, firstName: who ?? undefined, poster: poster.base64 }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const { id } = (await res.json()) as { id: string };
      setState({ kind: "done", id, poster: poster.url });
    } catch {
      setState({ kind: "error", message: "Sharing failed. Try again in a minute." });
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="caption share">
      {demo ? (
        <>
          <p className="big">Now see your own year</p>
          <p className="line">That was a made-up team. Sign in with Netlify to load your real builds.</p>
          <div className="actions">
            <button className="primary" onClick={props.onSignIn}>
              Sign in with Netlify
            </button>
            <button className="secondary" onClick={props.onExit}>
              Back to start
            </button>
          </div>
        </>
      ) : state.kind === "done" ? (
        <>
          <p className="big">Your year is in the sky</p>
          <p className="line">Send the link to someone who shipped with you.</p>
          <div className="linkrow">
            <a href={link} target="_blank" rel="noreferrer">
              {link.replace(/^https?:\/\//, "")}
            </a>
            <button className="secondary" onClick={copy}>
              {copied ? "Copied" : "Copy link"}
            </button>
            <a className="secondary" href={state.poster} download="unwrapped-2026.jpg">
              Save poster
            </a>
          </div>
        </>
      ) : (
        <>
          <p className="big">Add your year to the shared sky</p>
          <p className="line">We save the legend, your weekly and hourly counts, and a poster. Never project names, commit titles or your token.</p>
          {stats.firstName && (
            <label className="check">
              <input type="checkbox" checked={withName} onChange={(e) => setWithName(e.target.checked)} />
              Show my first name ({stats.firstName}) on the page
            </label>
          )}
          <div className="actions">
            <button className="primary" disabled={!props.token || state.kind === "busy"} onClick={share}>
              {state.kind === "busy" ? "Sharing" : "Share my year"}
            </button>
          </div>
          {props.legendState === "loading" && <p className="fact">Your legend is still being written.</p>}
          {props.legendState === "template" && !props.token && <p className="fact">Sharing is off right now. Your story above still works.</p>}
          {state.kind === "error" && (
            <p className="error" role="alert">
              {state.message}
            </p>
          )}
        </>
      )}
      <aside className="netlifyi">
        <p className="nf-title">Netli.fyi, for iPhone and Android</p>
        <p>Your deploys, builds and form submissions on your phone, with a push when a deploy fails.</p>
        <a className="nf-link" href="https://netli.fyi/get" target="_blank" rel="noreferrer">
          Get Netli.fyi
        </a>
      </aside>
    </div>
  );
}
