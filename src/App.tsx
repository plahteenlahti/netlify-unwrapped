import { Privacy } from "./ui/Privacy";
import { useCallback, useEffect, useRef, useState } from "react";
import { readSignInResult, startSignIn } from "./auth/netlify-oauth";
import { collectYear } from "./data/collect";
import { demoYear } from "./data/demo";
import { AuthError } from "./data/netlify";
import type { Progress, Team, YearStats } from "./data/types";

import { Story } from "./story/Story";

import { Landing } from "./ui/Landing";
import { Loading } from "./ui/Loading";
import { SharedPage } from "./ui/SharedPage";
import { TeamPick } from "./ui/TeamPick";

const CLIENT_ID = import.meta.env.VITE_NETLIFY_CLIENT_ID as string | undefined;

type Screen =
  | { kind: "landing"; error?: string; notice?: string }
  | { kind: "manage" }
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
  const [ready, setReady] = useState<YearStats | null>(null);
  const [screen, setScreen] = useState<Screen>(initialScreen);
  const [progress, setProgress] = useState<Progress | null>(null);
  const token = useRef<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const load = useCallback(async (teamSlug?: string) => {
    if (!token.current) return;
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setScreen({ kind: "loading" });
    setReady(null);
    setProgress(null);
    try {
      const res = await collectYear(token.current, { teamSlug, signal: ac.signal, onProgress: setProgress });
      if (ac.signal.aborted) return;
      if ("needTeam" in res) setScreen({ kind: "teams", teams: res.needTeam });
      else setReady(res);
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
      if (r.manage) setScreen({ kind: "manage" });
      else void load();
    }
  }, [load]);

  const signIn = (manage = false) => {
    if (!CLIENT_ID) {
      setScreen({
        kind: "landing",
        error: "Sign-in is not set up on this copy of Unwrapped. Watch the demo year for now.",
      });
      return;
    }
    startSignIn(CLIENT_ID, `${location.origin}/auth`, manage);
  };

  const home = () => {
    abort.current?.abort();
    token.current = null;
    setReady(null);
    setProgress(null);
    history.replaceState(null, "", "/");
    setScreen({ kind: "landing" });
    window.scrollTo(0, 0);
  };

  const deleted = () => {
    home();
    setScreen({
      kind: "landing",
      notice: "All saved recaps for your account have been deleted. You’re signed out.",
    });
  };

  const demo = () => {
    history.replaceState(null, "", "/?demo");
    setScreen({ kind: "story", stats: demoYear() });
  };

  return (
    <>
      {screen.kind === "landing" && (
        <Landing
          onManage={() => signIn(true)}
          notice={screen.notice}
          error={screen.error}
          onSignIn={() => signIn()}
          onDemo={demo}
        />
      )}
      {screen.kind === "manage" && (
        <main className="landing service-screen">
          <Privacy token={token.current} onCancel={home} onDeleted={deleted} />
        </main>
      )}
      {screen.kind === "teams" && (
        <TeamPick teams={screen.teams} onPick={(t) => void load(t)} onCancel={home} />
      )}
      {screen.kind === "loading" && (
        <Loading
          ready={!!ready}
          onComplete={() => ready && setScreen({ kind: "story", stats: ready })}
          progress={progress}
          onCancel={home}
        />
      )}
      {screen.kind === "story" && (
        <Story
          onManage={() => signIn(true)}
          onDeleted={deleted}
          netlifyToken={token.current}
          stats={screen.stats}
          onExit={home}
          onSignIn={() => signIn()}
        />
      )}
      {screen.kind === "sky" && <SharedPage id={screen.id} onHome={home} />}
    </>
  );
}
