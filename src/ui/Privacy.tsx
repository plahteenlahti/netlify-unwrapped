import { useEffect, useRef, useState } from "react";

type Props = {
  token?: string | null;
  onSignIn?: () => void;
  onDeleted?: () => void;
  onCancel?: () => void;
  sharing?: boolean;
};

export function NetlifyMark() {
  return <img src="/netlify-monogram-black.png" width="23" height="23" style={{ objectFit: "contain" }} alt="" />;
}

export function Privacy({ token, onSignIn, onDeleted, onCancel, sharing }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (onCancel) dialog.current?.showModal();
  }, [onCancel]);

  async function remove() {
    if (!token || busy || sharing) return;
    setBusy(true);
    setError("");
    try {
      const result = await fetch("/api/skies", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (result.status === 401) {
        setError("Sign out and sign in again to verify your Netlify account.");
        return;
      }
      if (!result.ok || !Number.isInteger((await result.json()).deleted)) throw new Error();
      onDeleted?.();
    } catch {
      setError("We couldn’t confirm deletion. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {!onCancel && (
        <button className="privacy-link" onClick={() => dialog.current?.showModal()}>
          Data &amp; deletion
        </button>
      )}
      <dialog
        className="privacy-dialog"
        ref={dialog}
        aria-labelledby="privacy-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          setConfirm(false);
          setError("");
          onCancel?.();
        }}
      >
        <div className="privacy-title">
          <h2 id="privacy-title">Your data</h2>
          <button disabled={busy} onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
        <p>
          <strong>In this tab.</strong> We read your Netlify profile, teams, projects, builds and recent
          deploys to make your recap. Signing out clears the private recap and access token from this tab.
        </p>
        <p>
          <strong>AI summary.</strong> A Netlify Function sends activity counts, timing and release
          comparisons to Claude through Netlify AI Gateway. Project names, commit messages and your token stay
          out of the AI request. We pay for the analysis. It uses none of your Netlify credits.
          We verify team membership with your Netlify token and allow one AI request per team per UTC day.
          We cache the generated text with a hashed team ID and a fingerprint of the stats.
          The next analysis request after midnight UTC clears expired entries. We also keep a daily request count.
          Optional Agent Runner reviews use your team’s credits only when you start one.
        </p>
        <p>
          <strong>Public links.</strong> Only when you create a link do we save your poster, summary, optional
          first name, project count, build time, weekly activity, deploy hours and failure count in Netlify
          Database. Anyone can view these through the gallery.
        </p>
        <p>
          To publish or delete, our server uses your token to verify your Netlify account. We store a hash of
          your account ID with each recap and discard the token after verification.
        </p>
        <p>
          <strong>Deletion.</strong> This removes every recap you published with this account across all
          teams, including posters and public links. Others may still have copies or cached previews. Optional
          agent runs and their history are managed in Netlify.
        </p>
        {token ? (
          <>
            {!confirm ? (
              <button className="privacy-action" disabled={sharing} onClick={() => setConfirm(true)}>
                Delete all my data
              </button>
            ) : (
              <div className="privacy-confirm">
                <p role="alert">
                  Permanently delete all your shared recaps and sign out? This cannot be undone.
                </p>
                <button disabled={busy} onClick={() => setConfirm(false)}>
                  Cancel
                </button>
                <button className="privacy-action" disabled={busy || sharing} onClick={remove}>
                  {busy ? "Deleting…" : "Delete all and sign out"}
                </button>
              </div>
            )}
            {sharing && <p role="status">Wait for your public link to finish saving.</p>}
            {error && <p role="alert">{error}</p>}
          </>
        ) : (
          <button className="privacy-action" onClick={onSignIn}>
            <NetlifyMark /> Sign in to manage deletion
          </button>
        )}
      </dialog>
    </>
  );
}
