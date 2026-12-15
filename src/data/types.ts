import type { Publish } from "./replay";
export const YEAR = 2026;
export const WEEKS = 53;

export type Team = { slug: string; name: string };

export type Progress = {
  phase: "user" | "teams" | "projects" | "weeks" | "deploys" | "done";
  /** 0..1 over the whole collection. */
  fraction: number;
  /** Weekly build counts known so far (length 53, zeros where unknown). */
  weeks: number[];
  /** Plain-English status, e.g. "Reading week 23 of 53". */
  label: string;
};

export type KeptDeploy = {
  at: number;
  failed: boolean;
  /** 0..23 in the viewer's time zone. */
  hour: number;
  /** 0 = Monday .. 6 = Sunday, viewer's time zone. */
  weekday: number;
};

export type YearStats = {
  source: "netlify" | "demo";
  firstName: string | null;
  teamName: string;
  teamSlug?: string;
  timeZone: string;
  generatedAt: number;
  /** Index of the current week (0..52); weeks after it are in the future. */
  currentWeek: number;

  totals: {
    builds: number;
    buildMinutes: number;
    /** Projects in the team. */
    projects: number;
    /** Projects with at least one build in 2026. */
    projectsWithBuilds: number;
    /** Projects created in 2026. */
    projectsStarted: number;
  };

  /** 53 weekly build counts. Week i = [Jan 1 + 7i days, +7 days) local time. */
  weeks: number[];
  /** How `weeks` was measured. */
  weekBasis: "weekly" | "monthly" | "deploys";
  brightestWeek: { index: number; count: number };
  /** Longest run of weeks with zero builds, up to the current week. */
  quietStretch: { length: number; start: number };
  activeWeeks: number;

  /** Deploys Netlify still keeps (it deletes older ones). */
  kept: {
    publishes: Publish[];
    count: number;
    oldestAt: number | null;
    /** Days covered, from the oldest kept deploy to now. */
    days: number;
    hours: number[]; // 24
    weekdays: number[]; // 7
    peakHour: number;
    peakWeekday: number;
    failed: number;
    /** Median minutes from a failed deploy to the next ready deploy of the same project. */
    medianRecoveryMin: number | null;
    /** Newest first, at most 4000. */
    deploys: KeptDeploy[];
  };

  /** Top 5 by builds. */
  topProjects: { name: string; builds: number; minutes: number }[];
  /** 12 most used commit-title words (lowercase, no stop words). Private. */
  topWords: string[];
  /** Plain notes about data we could not read. */
  notes: string[];
};
