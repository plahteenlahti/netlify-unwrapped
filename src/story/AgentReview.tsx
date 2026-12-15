import { useEffect, useRef, useState } from "react";
import { readReview, startReview, type ReviewSession } from "../data/agent-review";
import type { Publish } from "../data/replay";

type Review = {
  starting?: boolean;
  id?: string;
  session?: ReviewSession;
  message?: string;
};

const terminal: Record<string, string> = {
  done: "Review complete",
  await_input: "The agent has a question. Open the run to reply.",
  cancelled: "Review cancelled",
  interrupted: "Review interrupted",
  error: "The agent could not complete its review.",
};

export function AgentReview({ example, demo, token }: { example: Publish[]; demo: boolean; token: string | null }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef<AbortController | null>(null);
  const [open, setOpen] = useState(false);
  const [reviews, setReviews] = useState<Record<string, Review>>({});
  const first = example[0];
  const last = example[example.length - 1];
  const key = JSON.stringify([first?.siteId, first?.project, first?.at, last?.at, example.length]);
  const review = reviews[key];
  const runId = review?.id;

  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (!open || !runId || !token) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function check() {
      try {
        const session = await readReview(token!, runId!, controller.signal);
        if (controller.signal.aborted) return;
        setReviews(previous => ({ ...previous, [key]: { id: runId, session } }));
        if (session && terminal[session.state]) return;
      } catch {
        if (controller.signal.aborted) return;
        setReviews(previous => ({ ...previous, [key]: { id: runId, message: "Status unavailable. Rechecking shortly." } }));
      }
      timer = setTimeout(check, 5000);
    }
    void check();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [open, runId, token, key]);

  if (!first || (!demo && (!token || !last.siteId))) return null;

  async function start() {
    if (!token || demo || pending.current || review?.id) return;
    const controller = new AbortController();
    pending.current = controller;
    setReviews(previous => ({ ...previous, [key]: { starting: true } }));
    try {
      const id = await startReview(token, example, controller.signal);
      if (!controller.signal.aborted) setReviews(previous => ({ ...previous, [key]: { id } }));
    } catch (error) {
      if (!controller.signal.aborted) {
        const hint = error instanceof TypeError ? "Connection lost. Check Agent runs in Netlify before trying again." : (error as Error).message;
        setReviews(previous => ({ ...previous, [key]: { message: hint } }));
      }
    } finally {
      pending.current = null;
    }
  }

  const projectUrl = `https://app.netlify.com/projects/${encodeURIComponent(first.project)}/agent-runs`;
  return (
    <div className="agent-review">
      <button className="agent-open" onClick={() => { dialog.current?.showModal(); setOpen(true); }}>
        {runId ? "View agent review" : demo ? "Investigate this release" : "Agent review · uses team credits"} <span aria-hidden="true">↗</span>
      </button>
      <dialog ref={dialog} onClose={() => setOpen(false)} aria-labelledby="review-title">
        <div className="review-top"><span>Netlify Agent Runners · Ask mode</span>
          <button className="link" onClick={() => dialog.current?.close()}>Close</button>
        </div>
        <h2 id="review-title">Could these changes ship together?</h2>
        <p className="review-project">{first.project} · {example.length} production deploys</p>
        {demo ? <>
          <h3>Example review</h3>
          <p>Start by checking whether each merge to the production branch publishes immediately. If these changes belong to one feature, review them on one pull request and merge when the preview is ready. Keep a separate path for urgent fixes.</p>
          <p className="review-note">This sample illustrates the answer. On your own project, a Netlify agent can inspect the release configuration and cite what it finds.</p>
        </> : runId ? <>
          <h3 role="status">{review.message || terminal[review.session?.state ?? ""] || "Reading project files…"}</h3>
          {review.session?.result && <p className="review-answer">{review.session.result}</p>}
          <a className="nf-link" href={`${projectUrl}/${encodeURIComponent(runId)}`} target="_blank" rel="noreferrer">Open run in Netlify ↗</a>
        </> : <>
          <p>Ask an agent to inspect this project’s release configuration, cite the relevant files, and suggest one way to group related work while keeping urgent fixes moving.</p>
          <p className="review-note">Read-only review. Starting a run uses your team’s Netlify credits.</p>
          {review?.message && <p role="alert">{review.message} <a href={projectUrl} target="_blank" rel="noreferrer">Agent runs ↗</a></p>}
          <button className="primary" disabled={review?.starting} onClick={start}>{review?.starting ? "Starting review…" : "Start agent review"}</button>
        </>}
      </dialog>
    </div>
  );
}
