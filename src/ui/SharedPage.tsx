import { useEffect, useState } from "react";
import type { SharedSky } from "../shared/api";
import { plural } from "../story/format";

export function SharedPage({ id, onHome }: { id: string; onHome: () => void }) {
  const [sky, setSky] = useState<SharedSky | "missing" | null>(null);
  useEffect(() => {
    const ac = new AbortController();
    fetch(`/api/skies/${id}`, { signal: ac.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error();
        const result = await r.json();
        if (!ac.signal.aborted) setSky(result);
      })
      .catch(() => {
        if (!ac.signal.aborted) setSky("missing");
      });
    return () => ac.abort();
  }, [id]);
  return (
    <main className="shared-review">
      <header className="report-mast">
        <strong>Unwrapped</strong>
        <span>Netlify / 2026</span>
      </header>
      {sky === "missing" ? (
        <section>
          <h1>Review unavailable</h1>
          <p>Check the link or create your own review.</p>
        </section>
      ) : sky ? (
        <section>
          <h1>
            {sky.firstName ? sky.firstName + "’s" : "A team’s"} year <em>on Netlify.</em>
          </h1>
          {sky.hasPoster && (
            <img
              src={`/api/skies/${id}/poster.jpg`}
              width="1200"
              height="630"
              alt="The team’s illustrated year-in-review poster"
            />
          )}
          <p>{sky.legend}</p>
          <p>
            {plural(sky.projects, "project")} · {plural(sky.fallen, "failed deploy")} in the sample
          </p>
        </section>
      ) : (
        <p role="status">Loading the shared review…</p>
      )}
      <button className="primary" onClick={onHome}>
        Create your own review
      </button>
    </main>
  );
}
