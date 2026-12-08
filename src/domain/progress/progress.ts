import type { DrillResult } from '../../types/contracts';

/**
 * Player progression: XP, levels, daily streaks and the daily goal.
 * Pure functions over the saved drill results so every screen shows the same numbers.
 */

const DAY_MS = 86_400_000;

/** XP needed to go from level n to n+1 grows by LEVEL_STEP each level (level 1 -> 2 costs LEVEL_BASE). */
export const LEVEL_BASE = 100;
export const LEVEL_STEP = 50;

/** Daily goal choices, in XP. */
export const DAILY_GOAL_OPTIONS = [50, 100, 150] as const;
export type DailyGoalXp = (typeof DAILY_GOAL_OPTIONS)[number];
export const DEFAULT_DAILY_GOAL: DailyGoalXp = 100;

/** Level titles, career-mode style. Index = level band. */
export const LEVEL_TITLES = [
  'Trialist',
  'Academy',
  'Reserves',
  'First Team',
  'Starter',
  'Captain',
  'Club Legend',
] as const;

export interface XpBreakdown {
  readonly base: number;
  readonly performance: number;
  readonly total: number;
}

export interface LevelInfo {
  readonly level: number;
  readonly title: string;
  /** XP earned inside the current level. */
  readonly intoLevel: number;
  /** XP the current level needs in total. */
  readonly levelSize: number;
  /** 0..1 progress through the current level. */
  readonly progress: number;
  readonly totalXp: number;
}

export interface DailyGoalProgress {
  readonly goal: number;
  readonly earned: number;
  /** 0..1, capped. */
  readonly progress: number;
  readonly met: boolean;
}

export interface ProgressSummary {
  readonly totalXp: number;
  readonly level: LevelInfo;
  readonly streakDays: number;
  readonly bestStreakDays: number;
  readonly sessions: number;
  readonly today: DailyGoalProgress;
  /** Last 7 local days, oldest first: XP earned each day. */
  readonly week: readonly number[];
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const finite = (v: number): number => (Number.isFinite(v) ? v : 0);

/** XP for one finished drill: 40 for turning up, up to 60 more for how well it went. */
export function xpForResult(result: DrillResult): XpBreakdown {
  const base = 40;
  const m = result.metrics;
  let score: number;
  if (m.drillType === 'ball_mastery') {
    // touches carry most of it, rhythm and two-footedness the rest
    const touches = clamp(finite(m.touches) / 40, 0, 1);
    const rhythm = clamp(1 - finite(m.rhythmCv), 0, 1);
    const balance = clamp(finite(m.footBalance), 0, 1);
    score = touches * 0.6 + rhythm * 0.2 + balance * 0.2;
  } else {
    // a 5-10-5 under ~5 s is excellent, ~9 s is a starting point
    const time = finite(m.totalTimeMs) / 1000;
    const speed = time > 0 ? clamp((9 - time) / 4, 0, 1) : 0;
    const steady = clamp(1 - finite(m.splitCv) * 2, 0, 1);
    score = speed * 0.75 + steady * 0.25;
  }
  const performance = Math.round(score * 60);
  return { base, performance, total: base + performance };
}

/** XP a level needs: 100, 150, 200, ... */
export function levelSize(level: number): number {
  return LEVEL_BASE + LEVEL_STEP * (Math.max(1, Math.floor(level)) - 1);
}

export function levelTitle(level: number): string {
  const i = clamp(Math.floor((Math.max(1, level) - 1) / 2), 0, LEVEL_TITLES.length - 1);
  return LEVEL_TITLES[i] as string;
}

export function levelFromXp(totalXp: number): LevelInfo {
  const xp = Math.max(0, Math.floor(finite(totalXp)));
  let level = 1;
  let rest = xp;
  while (rest >= levelSize(level)) {
    rest -= levelSize(level);
    level += 1;
  }
  const size = levelSize(level);
  return {
    level,
    title: levelTitle(level),
    intoLevel: rest,
    levelSize: size,
    progress: rest / size,
    totalXp: xp,
  };
}

/** Local calendar day number of an instant (days since epoch, in the device's time zone). */
export function localDay(d: Date): number {
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS;
}

function dayOf(result: DrillResult): number | null {
  const t = Date.parse(result.startedAt);
  return Number.isFinite(t) ? localDay(new Date(t)) : null;
}

/**
 * Current streak: consecutive local days with at least one drill, ending today, or yesterday
 * (a streak stays alive until the end of the day after the last session).
 */
export function streakDays(results: readonly DrillResult[], now: Date): number {
  const days = new Set<number>();
  for (const r of results) {
    const d = dayOf(r);
    if (d !== null) days.add(d);
  }
  const today = localDay(now);
  let cursor = days.has(today) ? today : today - 1;
  let n = 0;
  while (days.has(cursor)) {
    n += 1;
    cursor -= 1;
  }
  return n;
}

export function bestStreakDays(results: readonly DrillResult[]): number {
  const days = [...new Set(results.map(dayOf).filter((d): d is number => d !== null))].sort(
    (a, b) => a - b,
  );
  let best = 0;
  let run = 0;
  let prev = Number.NaN;
  for (const d of days) {
    run = d === prev + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export function dailyGoalProgress(
  results: readonly DrillResult[],
  now: Date,
  goal: number = DEFAULT_DAILY_GOAL,
): DailyGoalProgress {
  const today = localDay(now);
  const earned = results
    .filter((r) => dayOf(r) === today)
    .reduce((s, r) => s + xpForResult(r).total, 0);
  const g = Math.max(1, goal);
  return { goal: g, earned, progress: clamp(earned / g, 0, 1), met: earned >= g };
}

export function summarizeProgress(
  results: readonly DrillResult[],
  now: Date,
  goal: number = DEFAULT_DAILY_GOAL,
): ProgressSummary {
  const totalXp = results.reduce((s, r) => s + xpForResult(r).total, 0);
  const today = localDay(now);
  const week = Array.from({ length: 7 }, () => 0);
  for (const r of results) {
    const d = dayOf(r);
    if (d === null) continue;
    const i = 6 - (today - d);
    if (i >= 0 && i < 7) week[i] = (week[i] as number) + xpForResult(r).total;
  }
  return {
    totalXp,
    level: levelFromXp(totalXp),
    streakDays: streakDays(results, now),
    bestStreakDays: bestStreakDays(results),
    sessions: results.length,
    today: dailyGoalProgress(results, now, goal),
    week,
  };
}

/**
 * Potential: where the OVR could reach with steady training, career-mode style.
 * Younger players and fewer sessions leave more headroom. Capped at 99.
 */
export function potentialOvr(currentOvr: number, age: number | null, sessions: number): number {
  const ovr = clamp(finite(currentOvr), 0, 99);
  const a = age === null || !Number.isFinite(age) ? 18 : age;
  const youth = clamp((23 - a) / 10, 0, 1); // 13 -> 1, 23+ -> 0
  const fresh = clamp(1 - sessions / 50, 0, 1);
  const headroom = 4 + 10 * youth + 4 * fresh;
  return Math.round(clamp(ovr + headroom, ovr, 99));
}
