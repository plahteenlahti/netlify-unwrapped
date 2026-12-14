import { useCallback, useEffect, useRef, useState } from "react";
import { readSignInResult, startSignIn } from "./auth/netlify-oauth";
import { collectYear } from "./data/collect";
import { demoYear } from "./data/demo";
import { AuthError } from "./data/netlify";
import type { Progress, Team, YearStats } from "./data/types";
import { SkyEngine } from "./sky/engine";
import { Story } from "./story/Story";
import { Fox } from "./ui/Fox";
import { Landing } from "./ui/Landing";
import { Loading } from "./ui/Loading";
import { SharedPage } from "./ui/SharedPage";
import { TeamPick } from "./ui/TeamPick";

const CLIENT_ID = import.meta.env.VITE_NETLIFY_CLIENT_ID as string | undefined;

type Screen =
  | { kind: "landing"; error?: string }
  | { kind: "teams"; teams: Team[] }
  | { kind: "loading" }
  | { kind: "story"; stats: YearStats }
  | { kind: "sky"; id: string };

function initialScreen(): Screen {
  const m = location.pathname.match(/^\/sky\/([0-9A-Za-z]{10})\/?$/);
  if (m) return { kind: "sky", id: m[1] };
  if (new URLSearchParams(location.search).has("demo")) return { kind: "story", stats: demoYear() };
  return { kind: "landing" };
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [engine, setEngine] = useState<SkyEngine | null>(null);
  const [screen, setScreen] = useState<Screen>(initialScreen);
  const [progress, setProgress] = useState<Progress | null>(null);
  const token = useRef<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    const e = new SkyEngine(canvasRef.current!);
    if (import.meta.env.DEV) (window as unknown as { sky: SkyEngine }).sky = e;
    setEngine(e);
    return () => e.dispose();
  }, []);

  const load = useCallback(async (teamSlug?: string) => {
    if (!token.current) return;
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setScreen({ kind: "loading" });
    setProgress(null);
    try {
      const res = await collectYear(token.current, { teamSlug, signal: ac.signal, onProgress: setProgress });
      if (ac.signal.aborted) return;
      if ("needTeam" in res) setScreen({ kind: "teams", teams: res.needTeam });
      else setScreen({ kind: "story", stats: res });
    } catch (err) {
      if (ac.signal.aborted) return;
      token.current = null;
      setScreen({
        kind: "landing",
        error:
          err instanceof AuthError
            ? "Netlify did not accept the sign-in. Sign in again."
            : "Netlify did not answer. Check your connection and sign in again.",
      });
    }
  }, []);

  useEffect(() => {
    const r = readSignInResult();
    if (!r) return;
    if ("error" in r) setScreen({ kind: "landing", error: r.error });
    else {
      token.current = r.token;
      void load();
    }
  }, [load]);

  const signIn = () => {
    if (!CLIENT_ID) {
      setScreen({ kind: "landing", error: "Sign-in is not set up on this copy of Unwrapped. Watch the demo year for now." });
      return;
    }
    startSignIn(CLIENT_ID, `${location.origin}/auth`);
  };

  const home = () => {
    abort.current?.abort();
    token.current = null;
    if (location.pathname !== "/" || location.search) history.replaceState(null, "", "/");
    setScreen({ kind: "landing" });
  };

  const demo = () => setScreen({ kind: "story", stats: demoYear() });

  return (
    <>
      <canvas ref={canvasRef} className="sky" aria-hidden="true" />
      {engine && <Fox engine={engine} />}
      {engine && screen.kind === "landing" && <Landing engine={engine} error={screen.error} onSignIn={signIn} onDemo={demo} />}
      {engine && screen.kind === "teams" && <TeamPick teams={screen.teams} onPick={(t) => void load(t)} onCancel={home} />}
      {engine && screen.kind === "loading" && <Loading engine={engine} progress={progress} onCancel={home} />}
      {engine && screen.kind === "story" && <Story engine={engine} stats={screen.stats} onExit={home} onSignIn={signIn} />}
      {engine && screen.kind === "sky" && <SharedPage engine={engine} id={screen.id} onHome={home} />}
    </>
  );
}
