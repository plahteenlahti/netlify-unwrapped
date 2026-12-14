export const API_BASE = "https://api.netlify.com/api/v1";

export class AuthError extends Error {
  constructor() {
    super("Netlify did not accept the sign-in. Please sign in again.");
    this.name = "AuthError";
  }
}

export class HttpError extends Error {
  constructor(public status: number, public path: string) {
    super(`Netlify answered ${status}`);
    this.name = "HttpError";
  }
}

export class BudgetError extends Error {
  constructor() {
    super("Request limit reached");
    this.name = "BudgetError";
  }
}

export type NetlifyClient = {
  get<T>(path: string): Promise<T>;
  readonly used: number;
};

const MAX_CONCURRENT = 6;
const MAX_REQUESTS = 250;
const MAX_TRIES = 3;
const MAX_WAIT_MS = 60_000;

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const t = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(signal!.reason);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export function retryDelayMs(res: Response, now = Date.now()): number {
  const after = res.headers.get("retry-after");
  if (after) {
    const s = Number(after);
    if (Number.isFinite(s)) return Math.min(Math.max(s * 1000, 0), MAX_WAIT_MS);
    const at = Date.parse(after);
    if (Number.isFinite(at)) return Math.min(Math.max(at - now, 0), MAX_WAIT_MS);
  }
  const reset = Number(res.headers.get("x-ratelimit-reset"));
  if (Number.isFinite(reset) && reset > 0) {
    const ms = reset > 1e12 ? reset : reset * 1000;
    return Math.min(Math.max(ms - now, 0), MAX_WAIT_MS);
  }
  return 1000;
}

export function createClient(
  token: string,
  opts: { signal?: AbortSignal; maxRequests?: number } = {},
): NetlifyClient {
  const { signal, maxRequests = MAX_REQUESTS } = opts;
  let used = 0;
  let active = 0;
  const queue: (() => void)[] = [];

  const acquire = () =>
    new Promise<void>((resolve) => {
      if (active < MAX_CONCURRENT) {
        active++;
        resolve();
      } else queue.push(resolve);
    });
  const release = () => {
    const next = queue.shift();
    if (next) next();
    else active--;
  };

  async function once(path: string): Promise<Response> {
    if (used >= maxRequests) throw new BudgetError();
    used++;
    return fetch(`${API_BASE}${path}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      signal,
    });
  }

  async function get<T>(path: string): Promise<T> {
    await acquire();
    try {
      let serverRetried = false;
      for (let attempt = 1; ; attempt++) {
        signal?.throwIfAborted();
        const res = await once(path);
        if (res.ok) return (await res.json()) as T;
        if (res.status === 401) throw new AuthError();
        if (res.status === 429 && attempt < MAX_TRIES) {
          await sleep(retryDelayMs(res), signal);
          continue;
        }
        if (res.status >= 500 && !serverRetried) {
          serverRetried = true;
          await sleep(500, signal);
          continue;
        }
        throw new HttpError(res.status, path);
      }
    } finally {
      release();
    }
  }

  return {
    get,
    get used() {
      return used;
    },
  };
}
