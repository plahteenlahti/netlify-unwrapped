export type Publish = { project: string; siteId?: string; deployId?: string; at: number };
export const DEPLOY_CREDITS = 15;
export const WINDOWS = [15, 30, 60] as const;

export type Opportunity = {
  project: string;
  minutes: number;
  publishes: number;
  avoided: number;
  groups: number;
  example: Publish[];
};

/** A batch can delay its earliest change by at most the selected window. */
export function replayReleases(publishes: Publish[], minutes: number) {
  const batches = new Map<string, Publish[]>();
  const projects = new Map<string, Opportunity>();
  let avoided = 0;
  let example: Publish[] = [];
  for (const publish of [...publishes].sort((a, b) => a.at - b.at)) {
    const key = publish.siteId || publish.project;
    const project = projects.get(key) ?? { project: publish.project, minutes, publishes: 0, avoided: 0, groups: 0, example: [] };
    projects.set(key, project);
    project.publishes++;
    const batch = batches.get(key);
    if (!batch || publish.at - batch[0].at > minutes * 60_000) {
      batches.set(key, [publish]);
    } else {
      batch.push(publish);
      if (batch.length === 2) project.groups++;
      avoided++;
      project.avoided++;
      if (batch.length > project.example.length) project.example = batch;
      if (batch.length > example.length) example = batch;
    }
  }
  const ranked = [...projects.values()].sort((a, b) => b.avoided - a.avoided || a.project.localeCompare(b.project));
  return { avoided, credits: avoided * DEPLOY_CREDITS, example, ranked };
}

export function compareReplays(publishes: Publish[]) {
  const windows = WINDOWS.map(minutes => replayReleases(publishes, minutes));
  // A shorter maximum delay wins when two scenarios save the same amount.
  const leaders = windows.map(w => w.ranked[0]).filter(p => p?.avoided > 0);
  const best = leaders.sort((a, b) => b.avoided - a.avoided || a.minutes - b.minutes)[0];
  return { windows, best };
}

// The function receives the leading scenario for each window, without project names or deploy IDs.
export type ReplayEvidence = Pick<Opportunity, "minutes" | "publishes" | "avoided" | "groups">;
export function replayEvidence(windows: ReturnType<typeof compareReplays>["windows"]): ReplayEvidence[] {
  return windows.flatMap(({ ranked }) => {
    if (!ranked[0]?.avoided) return [];
    const { minutes, publishes, avoided, groups } = ranked[0];
    return [{ minutes, publishes, avoided, groups }];
  });
}
