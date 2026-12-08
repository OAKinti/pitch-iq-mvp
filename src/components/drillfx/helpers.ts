import type { DrillType } from '../../types/contracts';
import { drillfxTokens } from '../../theme/tokens';

/**
 * Pure helpers for the drill-screen game feel. No React, no timers: everything is a function of the
 * live snapshot (count, elapsed time), so it is easy to test and never touches the drill engine.
 */

const { comboStep, shuttleLegs, ballDurationMs, xpMin, xpMax } = drillfxTokens;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const safe = (v: number): number => (Number.isFinite(v) ? Math.max(0, v) : 0);

/** Combo multiplier: x1 until 10 touches, x2 at 10, x3 at 20 ... */
export function comboLevel(count: number): number {
  return 1 + Math.floor(safe(count) / comboStep);
}

/** 0..1 fill of the meter that leads to the next combo level. */
export function comboMeter(count: number): number {
  return (Math.floor(safe(count)) % comboStep) / comboStep;
}

export function touchesToNextCombo(count: number): number {
  return comboStep - (Math.floor(safe(count)) % comboStep);
}

const MILESTONE_LABELS = ['Nice rhythm!', 'On fire!', 'Unstoppable!', 'Elite touch!'] as const;
const BEYOND_LABEL = 'Legend run!';

/** Burst label for an exact milestone count (10, 20, 30, 40 ...), otherwise null. */
export function milestoneLabel(count: number): string | null {
  const n = Math.floor(safe(count));
  if (n < comboStep || n % comboStep !== 0) return null;
  const i = n / comboStep - 1;
  return i < MILESTONE_LABELS.length ? (MILESTONE_LABELS[i] as string) : BEYOND_LABEL;
}

/**
 * Highest milestone crossed when the counter moves from `prev` to `next` (touches can arrive in
 * bursts, so a plain equality check would miss one). Null when nothing was crossed.
 */
export function crossedMilestone(prev: number, next: number): { count: number; label: string } | null {
  const a = Math.floor(safe(prev));
  const b = Math.floor(safe(next));
  if (b <= a) return null;
  const hit = Math.floor(b / comboStep) * comboStep;
  if (hit < comboStep || hit <= a) return null;
  const label = milestoneLabel(hit);
  return label ? { count: hit, label } : null;
}

/** Which of the shuttle's legs are done, for the filling segments. */
export function legSegments(count: number, total: number = shuttleLegs): boolean[] {
  const done = Math.floor(safe(count));
  return Array.from({ length: total }, (_, i) => i < done);
}

/** 0..1 session progress: time for ball mastery, legs for the shuttle (it has no fixed length). */
export function sessionProgress(drill: DrillType, elapsedMs: number, count: number, complete = false): number {
  if (complete) return 1;
  if (drill === 'ball_mastery') return clamp(safe(elapsedMs) / ballDurationMs, 0, 1);
  return clamp(safe(count) / shuttleLegs, 0, 1);
}

/**
 * "≈ +N XP" while the drill runs: 40 for showing up plus a guess at the performance part from the
 * current pace. It is a preview only; the real number comes from `xpForResult` on the results card.
 */
export function xpPreview(drill: DrillType, count: number, progress: number): number {
  const p = clamp(progress, 0, 1);
  const pace = drill === 'ball_mastery' ? (p > 0.1 ? safe(count) / p : 0) / 40 : safe(count) / shuttleLegs;
  const extra = clamp(pace, 0, 1) * (xpMax - xpMin) * 0.8;
  return clamp(Math.round(xpMin + extra), xpMin, xpMax);
}

export const XP_RANGE_TEXT = `+${xpMin}\u2013${xpMax} XP`;

export interface ToastPick {
  readonly key: string;
  readonly text: string;
  /** Keys to mark as shown: the chosen line plus any earlier ones it makes stale. */
  readonly consumes: readonly string[];
}

/**
 * Encouragement for the current moment, or null. `shown` holds keys already used this session so each
 * line appears once. Rate limiting (one toast per ~6 s) lives in the hook, not here.
 */
export function toastFor(
  drill: DrillType,
  count: number,
  progress: number,
  shown: ReadonlySet<string>,
): ToastPick | null {
  const candidates: { key: string; text: string }[] = [];
  const n = Math.floor(safe(count));
  if (drill === 'ball_mastery') {
    if (n >= 5) candidates.push({ key: 'start', text: 'Good start. Stay light on your toes.' });
    if (progress >= 0.5) candidates.push({ key: 'half', text: 'Halfway. Keep that rhythm.' });
    if (progress >= 0.8) candidates.push({ key: 'late', text: 'Last few seconds. Finish strong.' });
  } else {
    if (n >= 1) candidates.push({ key: 'leg1', text: 'First leg done. Plant and turn sharp.' });
    if (n >= 3) candidates.push({ key: 'half', text: 'Halfway through the legs. Stay low.' });
    if (n >= shuttleLegs - 1) candidates.push({ key: 'late', text: 'One leg to go. Everything you have.' });
  }
  const fresh = candidates.filter((c) => !shown.has(c.key));
  const last = fresh[fresh.length - 1];
  return last ? { ...last, consumes: fresh.map((c) => c.key) } : null;
}
