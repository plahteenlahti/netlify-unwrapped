import { Privacy } from "../ui/Privacy";
import { useCallback, useEffect, useRef, useState, type TouchEvent } from "react";
import type { YearStats } from "../data/types";
import type { LegendResponse } from "../shared/api";
import { cards, RecapCard } from "./RecapCard";
import { RecapDetails, type DetailChapter } from "./RecapDetails";
import { ReportArt } from "./ReportArt";
import { ShareScene } from "./ShareScene";
import { fetchLegend, localLegend } from "./request";
import "./recap.css";

const formerScenes = ["activity", "activity", "deploys", "projects", "deploys", "credits", "share", "share"];

function initialCard() {
  const scene = new URLSearchParams(location.search).get("scene");
  const id = location.hash.slice(1) || (scene ? formerScenes[Number(scene)] : "cover");
  return Math.max(
    0,
    cards.findIndex((card) => card.id === id),
  );
}

export function Story(props: {
  netlifyToken: string | null;
  stats: YearStats;
  onExit: () => void;
  onDeleted: () => void;
  onManage: () => void;
  onSignIn: () => void;
}) {
  const { stats } = props;
  const [index, setIndex] = useState(initialCard);
  const [response, setResponse] = useState<LegendResponse | null>();
  const [panel, setPanel] = useState<DetailChapter | "contents">("contents");
  const [visitedDetails, setVisitedDetails] = useState<DetailChapter[]>([]);
  const [sharing, setSharing] = useState(false);
  const [visitedShare, setVisitedShare] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const lastIndex = useRef(index);
  const card = cards[index];

  useEffect(() => {
    const ac = new AbortController();
    fetchLegend(stats, props.netlifyToken, ac.signal).then((result) => {
      if (!ac.signal.aborted) setResponse(result);
    });
    return () => ac.abort();
  }, [stats, props.netlifyToken]);

  const go = useCallback((next: number) => {
    if (next < 0 || next >= cards.length) return;
    dialog.current?.close();
    const url = new URL(location.href);
    url.searchParams.delete("scene");
    url.hash = cards[next].id;
    history.replaceState(null, "", url);
    setIndex(next);
  }, []);

  useEffect(() => {
    const readLocation = () => {
      dialog.current?.close();
      setIndex(initialCard());
    };
    window.addEventListener("hashchange", readLocation);
    return () => window.removeEventListener("hashchange", readLocation);
  }, []);

  useEffect(() => {
    if (cards[index].id === "share") setVisitedShare(true);
    if (lastIndex.current === index) return;
    lastIndex.current = index;
    if (body.current) {
      body.current.scrollTop = 0;
      body.current
        .querySelector<HTMLElement>(".recap-card:not([hidden]) :is(h1,h2)")
        ?.focus({ preventScroll: true });
    }
  }, [index]);

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        dialog.current?.open ||
        (e.target instanceof Element && e.target.closest("input,textarea,select,[contenteditable=true]"))
      )
        return;
      const dest = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: cards.length - 1 }[e.key];
      if (dest !== undefined) {
        e.preventDefault();
        go(dest);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [go, index]);

  function openPanel(which: DetailChapter | "contents") {
    setPanel(which);
    if (which !== "contents")
      setVisitedDetails((previous) => (previous.includes(which) ? previous : [...previous, which]));
    dialog.current?.showModal();
    if (dialog.current) dialog.current.scrollTop = 0;
  }
  function startSwipe(e: TouchEvent) {
    touch.current = null;
    const finger = e.touches[0];
    if (
      e.touches.length !== 1 ||
      finger.clientX < 20 ||
      finger.clientX > innerWidth - 20 ||
      (e.target instanceof Element && e.target.closest("a,button,input,label,select"))
    )
      return;
    touch.current = { x: finger.clientX, y: finger.clientY };
  }
  function finishSwipe(e: TouchEvent) {
    const start = touch.current;
    touch.current = null;
    if (!start || e.touches.length || window.getSelection()?.toString()) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.5) go(index + (dx < 0 ? 1 : -1));
  }

  return (
    <main className={`recap recap-${card.id}`} aria-label="Your Netlify year in review">
      <header className="recap-header">
        <div className="recap-track" aria-hidden="true">
          {cards.map((step, i) => (
            <i key={step.id} data-read={i <= index} />
          ))}
        </div>
        <div className="recap-mast">
          <strong>
            Unwrapped <em>’26</em>
          </strong>
          <button onClick={() => openPanel("contents")}>
            Contents <span className="contents-icon" aria-hidden="true" />
          </button>
        </div>
      </header>
      <div
        ref={body}
        className="recap-body"
        onTouchStart={startSwipe}
        onTouchEnd={finishSwipe}
        onTouchCancel={() => {
          touch.current = null;
        }}
      >
        <article className="recap-card recap-intro" hidden={card.id !== "cover"}>
          <ReportArt />
          <div className="intro-type">
            <p>
              {stats.source === "demo" ? "Demo team · " : ""}
              {stats.teamName}
            </p>
            <h1 tabIndex={-1}>
              Your year
              <br />
              <em>on Netlify.</em>
            </h1>
          </div>
        </article>
        {card.id !== "cover" && card.id !== "share" && (
          <RecapCard key={card.id} id={card.id} stats={stats} open={openPanel} />
        )}
        {(visitedShare || card.id === "share") && (
          <article className="recap-card recap-finale" hidden={card.id !== "share"}>
            <ShareScene
              netlifyToken={props.netlifyToken}
              busy={sharing}
              setBusy={setSharing}
              stats={stats}
              legend={response?.legend ?? localLegend(stats)}
              token={response?.token ?? null}
              loading={response === undefined}
              onManage={props.onManage}
              onSignIn={props.onSignIn}
            />
          </article>
        )}
      </div>
      <nav className="recap-nav" aria-label="Recap navigation">
        <button
          className="previous-card"
          aria-label="Previous card"
          disabled={index === 0}
          onClick={() => go(index - 1)}
        >
          ←
        </button>
        <span className="card-position" aria-live="polite" aria-atomic="true">
          <b>
            {String(index + 1).padStart(2, "0")} / {String(cards.length).padStart(2, "0")}
          </b>
          <span>{card.title}</span>
        </span>
        <button className="next-card" onClick={() => go(index === cards.length - 1 ? 0 : index + 1)}>
          {index === 0 ? "Start recap" : index === cards.length - 1 ? "Replay" : "Next"}{" "}
          <span aria-hidden="true">{index === cards.length - 1 ? "↺" : "→"}</span>
        </button>
      </nav>
      <dialog
        ref={dialog}
        className="recap-dialog year-review"
        aria-label={panel === "contents" ? "Recap contents" : "Recap details"}
      >
        <div className="dialog-bar">
          <strong>{panel === "contents" ? "Your recap" : "Details"}</strong>
          <button autoFocus onClick={() => dialog.current?.close()}>
            Close <span aria-hidden="true">×</span>
          </button>
        </div>
        {panel === "contents" && (
          <div className="recap-contents">
            <h2>Contents.</h2>
            <ol>
              {cards.map((step, i) => (
                <li key={step.id}>
                  <button aria-current={index === i ? "step" : undefined} onClick={() => go(i)}>
                    <span>{String(i + 1).padStart(2, "0")}</span>
                    {step.title}
                    <i aria-hidden="true">{index === i ? "●" : "→"}</i>
                  </button>
                </li>
              ))}
            </ol>
            <a className="app-link" href="https://netli.fyi/get">
              Netli.fyi for iPhone and Android ↗
            </a>
            {props.netlifyToken && (
              <Privacy token={props.netlifyToken} sharing={sharing} onDeleted={props.onDeleted} />
            )}
            <button className="exit-recap" onClick={props.onExit}>
              {stats.source === "demo" ? "Exit demo" : "Sign out"}
            </button>
          </div>
        )}
        {visitedDetails.map((chapter) => (
          <div key={chapter} hidden={panel !== chapter}>
            <RecapDetails
              chapter={chapter}
              stats={stats}
              netlifyToken={props.netlifyToken}
              advice={response?.replayAdvice}
            />
          </div>
        ))}
      </dialog>
    </main>
  );
}
