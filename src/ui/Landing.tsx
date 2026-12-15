import { NetlifyMark, Privacy } from "./Privacy";
import { useEffect, useRef, useState } from "react";
import type { Gallery } from "../shared/api";
import type { SkyEngine } from "../sky/engine";
import { galleryLayout } from "../sky/layouts";
import { fmt } from "../story/format";

const RESTING = [
  3, 4, 5, 6, 5, 7, 9, 10, 9, 8, 7, 9, 11, 13, 12, 10, 8, 7, 6, 5, 6, 8, 10, 12, 11, 9, 6, 4, 3, 4, 6, 8, 10,
  12, 13, 12, 11, 10, 9, 10, 12, 14, 15, 14, 12, 10, 9, 11, 13, 12, 9, 6, 4,
];

export function Landing(props: {
  error?: string;
  notice?: string;
  onManage: () => void;
  onSignIn: () => void;
  onDemo: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [community, setCommunity] = useState(false);
  const [gallery, setGallery] = useState<Gallery | null>(null);

  useEffect(() => {
    if (!community || !canvas.current || !gallery) return;
    let closed = false;
    let sky: SkyEngine | undefined;
    import("../sky/engine")
      .then(({ SkyEngine }) => {
        if (closed || !canvas.current) return;
        sky = new SkyEngine(canvas.current);
        sky.setWeeks(gallery.weeks.map((w, i) => w + RESTING[i]));
        sky.setAurora(1);
        sky.setEmbers(0);
        sky.setLayouts((v) => [galleryLayout(gallery, v)]);
        // The public gallery is an illustrated map; a still frame works with any motion preference.
        sky.setCovered(true);
        sky.onResize(() => sky?.snapshot());
      })
      .catch(() => {
        if (!closed) setCommunity(false);
      });
    return () => {
      closed = true;
      sky?.dispose();
    };
  }, [community, gallery]);

  useEffect(() => {
    const ac = new AbortController();
    fetch("/api/skies", { signal: ac.signal })
      .then((r) => (r.ok ? (r.json() as Promise<Gallery>) : null))
      .then((g) => {
        if (!g) return;
        setGallery(g);
      })
      .catch(() => {});
    return () => ac.abort();
  }, []);

  return (
    <main className={community ? "landing welcome community" : "landing welcome"}>
      {community && <canvas ref={canvas} className="sky" aria-hidden="true" />}
      <header className="bar">
        <span className="mark">Unwrapped</span>
        <span className="edition">Netlify / 2026</span>
      </header>
      <section className="landing-copy">
        <div className="welcome-title">
          <h1>
            Your year in <em>northern lights.</em>
          </h1>
          <p className="lede">
            See what your team built in 2026 and which production deploys you could combine to save credits.
          </p>
        </div>
        <div className="welcome-controls">
          {props.notice && <p role="status">{props.notice}</p>}
          {props.error && (
            <p className="error" role="alert">
              {props.error}
            </p>
          )}
          <div className="actions">
            <button className="primary netlify-login" onClick={props.onSignIn}>
              <NetlifyMark />
              Sign in with Netlify
            </button>
            <button className="secondary" onClick={props.onDemo}>
              Explore the demo →
            </button>
          </div>
          <p className="fine">
            {gallery && gallery.skies.length > 0 && (
              <>
                <button
                  className="sky-switch"
                  aria-pressed={community}
                  onClick={() => setCommunity(!community)}
                >
                  {community
                    ? "Back to cover"
                    : `Explore ${fmt(gallery.total)} shared ${gallery.total === 1 ? "review" : "reviews"}`}
                </button>
                . <a href={`/sky/${gallery.skies[0].id}`}>Read the latest review</a>.{" "}
              </>
            )}
            We use your build and deploy stats for the recap. We cover the AI analysis. It costs your team zero Netlify credits. Sharing is optional.
          </p>
          <Privacy onSignIn={props.onManage} />
        </div>
      </section>
    </main>
  );
}
