import { WEEKS, YEAR, type Progress, type Team, type YearStats } from "./types";
import { AuthError, createClient, type NetlifyClient } from "./netlify";
import {
  currentWeekOf,
  monthWindows,
  num,
  spreadMonths,
  summarizeKept,
  topWords,
  weekIndex,
  weekStats,
  weekWindows,
  yearStart,
  type RawDeploy,
  type Window,
} from "./aggregate";

export type CollectOptions = {
  teamSlug?: string;
  onProgress?: (p: Progress) => void;
  signal?: AbortSignal;
  now?: Date;
  timeZone?: string;
};

type ApiUser = { full_name?: string | null };
type ApiAccount = { slug?: string; name?: string | null };
type ApiSite = {
  id?: string;
  name?: string;
  account_slug?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
};
type ApiPerSite = {
  data?: {
    site_id?: string;
    site_name?: string;
    site_custom_domain?: string | null;
    minutes?: number | string;
    builds_count?: number | string;
    average_sec?: number | string;
  }[];
};
type ApiDeploy = {
  id?: string;
  context?: string;
  published_at?: string | null;
  draft?: boolean;
  created_at?: string | null;
  state?: string | null;
  error_message?: string | null;
  title?: string | null;
  deploy_time?: number | string | null;
};

type ProjectCount = { id: string; name: string; builds: number; minutes: number };

const WEEKLY_PROJECT_LIMIT = 300;
const DEPLOY_PROJECTS = 8;
const MAX_PAGES = 10;
const PER_PAGE = 100;

function firstNameOf(fullName: string | null | undefined): string | null {
  const first = fullName?.trim().split(/\s+/)[0];
  return first || null;
}

function perSitePath(team: string, w: Window): string {
  return `/${encodeURIComponent(team)}/builds/per_site?from=${w.from}&to=${w.to}`;
}

function rows(res: ApiPerSite) {
  return Array.isArray(res?.data) ? res.data : [];
}

function sumBuilds(res: ApiPerSite): number {
  return rows(res).reduce((a, r) => a + num(r.builds_count), 0);
}

function isCanceled(d: ApiDeploy): boolean {
  return /cancel+ed/i.test(d.error_message ?? "");
}

export async function collectYear(
  token: string,
  opts: CollectOptions = {},
): Promise<YearStats | { needTeam: Team[] }> {
  const timeZone = opts.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const nowMs = (opts.now ?? new Date()).getTime();
  const api = createClient(token, { signal: opts.signal });
  const notes: string[] = [];
  let weeks = new Array<number>(WEEKS).fill(0);
  let lastFraction = 0;
  const progress = (phase: Progress["phase"], fraction: number, label: string, partial = weeks) => {
    if (opts.signal?.aborted || fraction < lastFraction) return;
    lastFraction = fraction;
    opts.onProgress?.({ phase, fraction, weeks: [...partial], label });
  };

  progress("user", 0.01, "Checking your account");
  const user = await api.get<ApiUser>("/user");
  const firstName = firstNameOf(user?.full_name);

  progress("teams", 0.04, "Finding your teams");
  const accounts = await api.get<ApiAccount[]>("/accounts");
  const teams: Team[] = (Array.isArray(accounts) ? accounts : [])
    .filter((a) => a.slug)
    .map((a) => ({ slug: a.slug as string, name: a.name || (a.slug as string) }));
  let team: Team | undefined;
  if (opts.teamSlug) team = teams.find((t) => t.slug === opts.teamSlug) ?? { slug: opts.teamSlug, name: opts.teamSlug };
  else if (teams.length > 1) return { needTeam: teams };
  else team = teams[0];
  if (!team) throw new Error("No Netlify team found for this account.");

  progress("projects", 0.07, "Counting your projects");
  const sites: ApiSite[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const batch = await api.get<ApiSite[]>(`/sites?filter=all&per_page=${PER_PAGE}&page=${page}`);
    if (!Array.isArray(batch)) break;
    sites.push(...batch.filter((s) => s.id && (s.account_slug == null || s.account_slug === team!.slug)));
    if (batch.length < PER_PAGE) break;
    if (page === MAX_PAGES) notes.push("You have many projects, so only the first 1,000 were read.");
  }
  const start = yearStart(timeZone);
  const projectsStarted = sites.filter((s) => {
    const t = Date.parse(s.created_at ?? "");
    return Number.isFinite(t) && weekIndex(t, timeZone) >= 0 && t <= nowMs;
  }).length;
  const siteName = new Map(sites.map((s) => [s.id as string, s.name ?? ""]));

  progress("weeks", 0.12, "Reading monthly build totals");
  let weekBasis: YearStats["weekBasis"] = "monthly";
  let perProject = new Map<string, ProjectCount>();
  let totalsBuilds = 0;
  let totalsMinutes = 0;
  let perSiteOk = true;
  const months = monthWindows(nowMs, timeZone);
  try {
    const monthly = await Promise.all(months.map((w) => api.get<ApiPerSite>(perSitePath(team!.slug, w))));
    const monthCounts = new Array<number>(12).fill(0);
    monthly.forEach((res, i) => {
      for (const r of rows(res)) {
        const id = r.site_id ?? r.site_name ?? "";
        const p = perProject.get(id) ?? { id, name: r.site_name || siteName.get(id) || id, builds: 0, minutes: 0 };
        p.builds += num(r.builds_count);
        p.minutes += num(r.minutes);
        perProject.set(id, p);
        monthCounts[months[i].month] += num(r.builds_count);
        totalsBuilds += num(r.builds_count);
        totalsMinutes += num(r.minutes);
      }
    });
    weeks = spreadMonths(monthCounts, nowMs, timeZone);
    progress("weeks", 0.25, "Read every month");

    if (sites.length <= WEEKLY_PROJECT_LIMIT) {
      const windows = weekWindows(nowMs, timeZone);
      const weekly = new Array<number>(WEEKS).fill(0);
      let done = 0;
      try {
        await Promise.all(
          windows.map(async (w, i) => {
            weekly[i] = sumBuilds(await api.get<ApiPerSite>(perSitePath(team!.slug, w)));
            done++;
            progress("weeks", 0.25 + 0.5 * (done / windows.length), `Read ${done} of ${windows.length} weeks`, weekly);
          }),
        );
        weeks = weekly;
        weekBasis = "weekly";
      } catch (e) {
        if (e instanceof AuthError || opts.signal?.aborted) throw e;
        notes.push("Some weeks could not be read, so each month's builds are spread evenly over its weeks.");
      }
    } else {
      notes.push("You have many projects, so each month's builds are spread evenly over its weeks.");
    }
  } catch (e) {
    if (e instanceof AuthError || opts.signal?.aborted) throw e;
    perSiteOk = false;
    perProject = new Map();
    weekBasis = "deploys";
    notes.push("Netlify did not share build counts for this team, so the year is built from the deploys it still keeps.");
  }

  progress("deploys", 0.78, "Reading recent deploys");
  const byBuilds = [...perProject.values()]
    .filter((p) => p.builds > 0 && siteName.has(p.id))
    .sort((a, b) => b.builds - a.builds)
    .map((p) => p.id);
  // Direct uploads can publish a project without running a Netlify build.
  const recentlyUpdated = [...sites]
    .sort((a, b) => (Date.parse(b.updated_at ?? "") || 0) - (Date.parse(a.updated_at ?? "") || 0))
    .map((s) => s.id as string);
  const deploySites = [...new Set([...byBuilds, ...recentlyUpdated])].slice(0, DEPLOY_PROJECTS);

  const raw: RawDeploy[] = [];
  const deployMinutes = new Map<string, number>();
  let deploysDone = 0;
  let deploysIncomplete = false;
  await Promise.all(
    deploySites.map(async (id) => {
      const seen = new Set<string>();
      try {
        for (let page = 1; page <= MAX_PAGES; page++) {
          const batch = await api.get<ApiDeploy[]>(
            `/sites/${encodeURIComponent(id)}/deploys?per_page=${PER_PAGE}&page=${page}`,
          );
          if (!Array.isArray(batch) || !batch.length) break;
          let oldest = Infinity;
          for (const d of batch) {
            const at = Date.parse(d.created_at ?? "");
            if (!Number.isFinite(at)) continue;
            oldest = Math.min(oldest, at);
            if (at < start || at > nowMs) continue;
            if (d.id && seen.has(d.id)) continue;
            if (d.id) seen.add(d.id);
            if (d.state !== "ready" && d.state !== "error") continue;
            if (d.state === "error" && isCanceled(d)) continue;
            const publishedAt = Date.parse(d.published_at ?? "");
            const published = d.context === "production" && !d.draft && d.state === "ready" && publishedAt >= start && publishedAt <= nowMs;
            raw.push({ at, failed: d.state === "error", project: id, title: d.title,
              publish: published ? { project: siteName.get(id) || id, siteId: id, deployId: d.id, at: publishedAt } : undefined,
            });
            deployMinutes.set(id, (deployMinutes.get(id) ?? 0) + num(d.deploy_time) / 60);
          }
          if (batch.length < PER_PAGE || oldest < start) break;
        }
      } catch (e) {
        if (e instanceof AuthError || opts.signal?.aborted) throw e;
        deploysIncomplete = true;
      }
      deploysDone++;
      progress("deploys", 0.78 + 0.2 * (deploysDone / Math.max(1, deploySites.length)), `Reading deploys of project ${deploysDone} of ${deploySites.length}`);
    }),
  );
  if (deploysIncomplete) notes.push("Some recent deploys could not be read.");

  const kept = summarizeKept(raw, nowMs, timeZone);
  if (kept.count) {
    notes.push(
      `Netlify deletes older deploys, so the hour and failure numbers cover the last ${kept.days} days.`,
    );
  }

  if (!perSiteOk) {
    for (const d of raw) {
      const w = weekIndex(d.at, timeZone);
      if (w >= 0) weeks[w]++;
      const p = perProject.get(d.project) ?? { id: d.project, name: siteName.get(d.project) || d.project, builds: 0, minutes: 0 };
      p.builds++;
      perProject.set(d.project, p);
    }
    for (const [id, minutes] of deployMinutes) {
      const p = perProject.get(id);
      if (p) p.minutes = minutes;
    }
    totalsBuilds = raw.length;
    totalsMinutes = [...deployMinutes.values()].reduce((a, b) => a + b, 0);
  }

  const currentWeek = currentWeekOf(nowMs, timeZone);
  for (let i = currentWeek + 1; i < WEEKS; i++) weeks[i] = 0;
  const projects = [...perProject.values()];
  const stats: YearStats = {
    source: "netlify",
    firstName,
    teamName: team.name,
    teamSlug: team.slug,
    timeZone,
    generatedAt: nowMs,
    currentWeek,
    totals: {
      builds: Math.round(totalsBuilds),
      buildMinutes: Math.round(totalsMinutes),
      projects: sites.length,
      projectsWithBuilds: projects.filter((p) => p.builds > 0).length,
      projectsStarted,
    },
    weeks,
    weekBasis,
    ...weekStats(weeks, currentWeek),
    kept,
    topProjects: projects
      .filter((p) => p.builds > 0)
      .sort((a, b) => b.builds - a.builds || b.minutes - a.minutes)
      .slice(0, 5)
      .map((p) => ({ name: p.name, builds: Math.round(p.builds), minutes: Math.round(p.minutes) })),
    topWords: topWords(raw.map((d) => d.title)),
    notes,
  };
  progress("done", 1, `Your ${YEAR} is ready`);
  return stats;
}
