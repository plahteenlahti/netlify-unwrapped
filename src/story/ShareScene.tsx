import { NetlifyMark, Privacy } from "../ui/Privacy";
import { useEffect, useRef, useState } from "react";
import type { YearStats } from "../data/types";
import type { Legend } from "../shared/api";
import { makePoster } from "../sky/poster";
import { plural } from "./format";

export function ShareScene({
  stats,
  legend,
  token,
  loading,
  busy,
  setBusy,
  netlifyToken,
  onManage,
  onSignIn,
}: {
  stats: YearStats;
  legend: Legend;
  token: string | null;
  loading: boolean;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  netlifyToken: string | null;
  onManage: () => void;
  onSignIn: () => void;
}) {
  const demo = stats.source === "demo";
  const [withName, setWithName] = useState(false);
  const name = withName ? stats.firstName : null;
  const [preview, setPreview] = useState<{ name: string | null; url: string; base64: string }>();

  const [id, setId] = useState("");
  const [message, setMessage] = useState("");
  const started = useRef(false);
  useEffect(() => {
    let closed = false;
    makePoster(stats, name)
      .then((card) => {
        if (!closed) setPreview({ name, ...card });
      })
      .catch(() => {
        if (!closed) setMessage("The poster could not load. Refresh the page to try again.");
      });
    return () => {
      closed = true;
    };
  }, [stats, name]);
  const ready = preview && preview.name === name;
  const publicLink = `${location.origin}/sky/${id}`;
  async function publish() {
    if (!netlifyToken || !token || !ready || started.current) return;
    started.current = true;
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch("/api/skies", {
        method: "POST",
        headers: { "content-type": "application/json", Authorization: `Bearer ${netlifyToken}` },
        body: JSON.stringify({ token, firstName: name ?? undefined, poster: preview.base64 }),
      });
      if (!r.ok) throw new Error();
      const body = await r.json();
      if (!/^[A-Za-z0-9]{10}$/.test(body.id)) throw new Error();
      setId(body.id);
      setMessage("Your public link is ready.");
    } catch {
      setMessage("We couldn’t create the link. Try again.");
      started.current = false;
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(publicLink);
      setMessage("Link copied.");
    } catch {
      setMessage("Select the public link below to copy it.");
    }
  }
  async function nativeShare() {
    try {
      await navigator.share({ title: "My 2026 on Netlify", url: publicLink });
    } catch (e) {
      if ((e as Error).name !== "AbortError") setMessage("Use Copy link to share your review.");
    }
  }
  const alt = `2026 on Netlify. ${plural(stats.totals.builds, stats.weekBasis === "deploys" ? "recent deploy" : "build")} across ${plural(stats.totals.projectsWithBuilds, "project")}. Illustrated winter landscape with a weekly activity chart.`;
  return (
    <>
      <div className="share-intro">
        <h1 tabIndex={-1}>
          Share your <em>year.</em>
        </h1>
        <p>
          {demo
            ? "Sign in for an AI recap of your builds and deploys. Sharing is optional."
            : "Send your team a look back at what you built together."}
        </p>
      </div>
      <figure className="share-preview">
        {ready && <img width="1200" height="630" src={preview.url} alt={alt} />}
        <figcaption>{legend.legend}</figcaption>
      </figure>
      <div className="share-controls">
        {!demo && !id && (
          <>
            <p className="share-privacy">
              Your poster, summary and activity counts will be public until you delete them under Contents →
              Data &amp; deletion. Project names and credit estimates stay private.
            </p>
            {stats.firstName && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={withName}
                  disabled={busy}
                  onChange={(e) => setWithName(e.target.checked)}
                />
                Include my first name ({stats.firstName})
              </label>
            )}
          </>
        )}
        <div className="actions">
          {demo ? (
            <button className="primary netlify-login" onClick={onSignIn}>
              <NetlifyMark />
              Create my year in review
            </button>
          ) : id ? (
            <>
              {typeof navigator.share === "function" && (
                <button className="primary" onClick={nativeShare}>
                  Share my year
                </button>
              )}
              <button className="secondary" onClick={copy}>
                Copy link
              </button>
              <a className="secondary" href={`/api/skies/${id}/poster.jpg`} download="my-netlify-year.jpg">
                Save poster
              </a>
            </>
          ) : (
            <button className="primary" onClick={publish} disabled={!ready || !token || busy}>
              {busy ? "Creating link…" : "Create public link"}
            </button>
          )}
        </div>
        {demo && <Privacy onSignIn={onManage} />}
        {id && (
          <a className="public-link" href={publicLink}>
            {publicLink}
          </a>
        )}
        {!demo && !token && (
          <p>{loading ? "Preparing your review…" : "Link sharing is unavailable right now."}</p>
        )}
        <p role="status">{message}</p>
      </div>
    </>
  );
}
