const STATE_KEY = "ff-oauth-state";

export function startSignIn(clientId: string, redirectUri: string, manage = false): void {
  const state = (manage ? "manage-" : "") + crypto.randomUUID();
  sessionStorage.setItem(STATE_KEY, state);
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: "token",
    redirect_uri: redirectUri,
    state,
  });
  location.assign(`https://app.netlify.com/authorize?${params}`);
}

export function readSignInResult(): { token: string; manage: boolean } | { error: string } | null {
  const hash = location.hash.replace(/^#/, "");
  if (!hash) return null;
  const params = new URLSearchParams(hash);
  const token = params.get("access_token");
  const error = params.get("error");
  if (!token && !error) return null;

  const expected = sessionStorage.getItem(STATE_KEY);
  sessionStorage.removeItem(STATE_KEY);
  history.replaceState(null, "", "/");

  if (!expected || params.get("state") !== expected) {
    return { error: "Sign-in could not be checked. Please try again." };
  }
  if (error) return { error: params.get("error_description") || error };
  return { token: token as string, manage: expected.startsWith("manage-") };
}
