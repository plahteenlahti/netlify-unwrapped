import { useEffect, useState } from "react";
import type { Gallery } from "../shared/api";
import type { SkyEngine } from "../sky/engine";
import { galleryLayout } from "../sky/layouts";
import { fmt } from "../story/format";

const RESTING = [3, 4, 5, 6, 5, 7, 9, 10, 9, 8, 7, 9, 11, 13, 12, 10, 8, 7, 6, 5, 6, 8, 10, 12, 11, 9, 6, 4, 3, 4, 6, 8, 10, 12, 13, 12, 11, 10, 9, 10, 12, 14, 15, 14, 12, 10, 9, 11, 13, 12, 9, 6, 4];

export function Landing(props: { engine: SkyEngine; error?: string; onSignIn: () => void; onDemo: () => void }) {
  const { engine } = props;
  const [gallery, setGallery] = useState<Gallery | null>(null);

  useEffect(() => {
    engine.setAurora(0.75);
    engine.setPole(false);
    engine.setEmbers(1);
    engine.setWeeks(RESTING);
    engine.setLayouts(null);
    const ac = new AbortController();
    fetch("/api/skies", { signal: ac.signal })
      .then((r) => (r.ok ? (r.json() as Promise<Gallery>) : null))
      .then((g) => {
        if (!g) return;
        setGallery(g);
        if (g.total >= 3) engine.setWeeks(g.weeks.map((w, i) => w + RESTING[i] * Math.max(1, g.total / 10)));
        if (g.skies.length) {
          engine.setLayouts((v) => [galleryLayout(g, v)]);
          engine.setProgress(0);
        }
      })
      .catch(() => {});
    return () => ac.abort();
  }, [engine]);

  return (
    <main className="landing">
      <header className="bar">
        <span className="mark">Fox Fires</span>
      </header>
      <section className="landing-copy">
        <h1>Your 2026 on Netlify, as northern lights</h1>
        <p className="lede">
          In Finnish the aurora is <em>revontulet</em>, fox fires: a fox runs over the fells and its tail sweeps
          sparks into the sky. Sign in and every build you made this year becomes one of those sparks.
        </p>
        {props.error && (
          <p className="error" role="alert">
            {props.error}
          </p>
        )}
        <div className="actions">
          <button className="primary" onClick={props.onSignIn}>
            Sign in with Netlify
          </button>
          <button className="secondary" onClick={props.onDemo}>
            Watch a demo year
          </button>
        </div>
        <p className="fine">
          {gallery && gallery.total > 0 ? `${fmt(gallery.total)} ${gallery.total === 1 ? "year shines" : "years shine"} in the shared sky above. ` : ""}
          Your Netlify token stays in this tab and is only sent to Netlify. To write your legend, only totals go to our
          server. Nothing is saved unless you share. You can remove access at any time in Netlify under User settings,
          Applications.
        </p>
      </section>
    </main>
  );
}
