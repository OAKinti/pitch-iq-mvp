import type { IconName } from '../Icon';
import type { ProgressSummary } from '../../domain/progress';
import type { AgeBracket, DrillResult, DrillType, PlayerPosition } from '../../types/contracts';

/** Pure career-hub view model: trophies, season path and small copy helpers. No React. */

const TOUCH_TROPHY = 50;
const SHUTTLE_TROPHY_MS = 6000;
const STREAK_TROPHY_DAYS = 3;
const LEVEL_TROPHY = 3;
const MS_PER_SECOND = 1000;

export type TrophyIcon = IconName | 'flame';

export interface Trophy {
  readonly id: string;
  readonly title: string;
  /** What the player has to do (shown on locked trophies). */
  readonly requirement: string;
  readonly icon: TrophyIcon;
  readonly earned: boolean;
}

/** Computes the trophy cabinet from saved results plus the shared progress summary. */
export function computeTrophies(results: readonly DrillResult[], summary: ProgressSummary): Trophy[] {
  const touches = results.some((r) => r.metrics.drillType === 'ball_mastery' && r.metrics.touches >= TOUCH_TROPHY);
  const sub6 = results.some(
    (r) =>
      r.metrics.drillType === 'agility_shuttle' &&
      r.metrics.totalTimeMs > 0 &&
      r.metrics.totalTimeMs < SHUTTLE_TROPHY_MS,
  );
  const goal = summary.today.goal;
  const goalMet = summary.today.met || summary.week.some((xp) => xp >= goal);
  return [
    {
      id: 'first_session',
      title: 'Debut',
      requirement: 'Finish your first session',
      icon: 'play',
      earned: summary.sessions >= 1,
    },
    {
      id: 'streak_3',
      title: 'On a roll',
      requirement: `Train ${STREAK_TROPHY_DAYS} days in a row`,
      icon: 'flame',
      earned: summary.bestStreakDays >= STREAK_TROPHY_DAYS,
    },
    {
      id: 'daily_goal',
      title: 'Goal getter',
      requirement: 'Meet your daily goal',
      icon: 'target',
      earned: goalMet,
    },
    {
      id: 'level_3',
      title: 'Rising star',
      requirement: `Reach level ${LEVEL_TROPHY}`,
      icon: 'shield',
      earned: summary.level.level >= LEVEL_TROPHY,
    },
    {
      id: 'touches_50',
      title: 'Fifty touches',
      requirement: `${TOUCH_TROPHY} touches in one Ball Mastery`,
      icon: 'trophy',
      earned: touches,
    },
    {
      id: 'sub6_shuttle',
      title: 'Quick feet',
      requirement: `Beat ${SHUTTLE_TROPHY_MS / MS_PER_SECOND} s on the 5-10-5 shuttle`,
      icon: 'train',
      earned: sub6,
    },
  ];
}

export type NodeState = 'done' | 'next' | 'open' | 'locked';

export interface PathNode {
  readonly id: string;
  readonly label: string;
  readonly sub: string;
  readonly icon: IconName;
  readonly state: NodeState;
  /** Unlocked nodes open the Combine. */
  readonly drill: DrillType | null;
}

const LIVE_NODES: ReadonlyArray<{ id: DrillType; label: string; icon: IconName }> = [
  { id: 'ball_mastery', label: 'Ball Mastery', icon: 'target' },
  { id: 'agility_shuttle', label: '5-10-5 Shuttle', icon: 'train' },
];

const FUTURE_NODES: ReadonlyArray<{ id: string; label: string; icon: IconName }> = [
  { id: 'weak_foot_wall', label: 'Weak-foot Wall Passes', icon: 'lock' },
  { id: 'first_touch_pressure', label: 'First Touch Under Pressure', icon: 'lock' },
  { id: 'sprint_finishing', label: 'Sprint Finishing', icon: 'lock' },
];

/**
 * The season path. The first unfinished live drill is "next"; once both are done the one practised
 * longest ago is offered again so the path always has a pulsing call to action.
 */
export function buildSeasonPath(results: readonly DrillResult[]): PathNode[] {
  const lastDone = new Map<DrillType, number>();
  for (const r of results) {
    const t = Date.parse(r.startedAt);
    const stamp = Number.isFinite(t) ? t : 0;
    lastDone.set(r.drillType, Math.max(lastDone.get(r.drillType) ?? 0, stamp));
  }
  const firstOpen = LIVE_NODES.find((n) => !lastDone.has(n.id));
  const oldest = [...LIVE_NODES].sort((a, b) => (lastDone.get(a.id) ?? 0) - (lastDone.get(b.id) ?? 0))[0];
  const nextId = (firstOpen ?? oldest)?.id;
  const live: PathNode[] = LIVE_NODES.map((n) => {
    const done = lastDone.has(n.id);
    const state: NodeState = n.id === nextId ? 'next' : done ? 'done' : 'open';
    const sub = n.id === nextId ? (done ? 'Beat your best' : 'Up next') : done ? 'Complete' : 'Ready';
    return { id: n.id, label: n.label, sub, icon: n.icon, state, drill: n.id };
  });
  const future: PathNode[] = FUTURE_NODES.map((n) => ({
    id: n.id,
    label: n.label,
    sub: 'Concept preview',
    icon: n.icon,
    state: 'locked',
    drill: null,
  }));
  return [...live, ...future];
}

/** Ball Mastery done and next is the shuttle (or vice versa): which node carries the bubble. */
export function nextNode(path: readonly PathNode[]): PathNode | undefined {
  return path.find((n) => n.state === 'next');
}

const POSITION_NAME: Record<PlayerPosition, string> = {
  GK: 'Goalkeeper',
  DEF: 'Defender',
  MID: 'Midfielder',
  FWD: 'Forward',
};
export const positionName = (p: PlayerPosition): string => POSITION_NAME[p];

const AGE_FOR_BRACKET: Record<AgeBracket, number> = {
  under_13: 12,
  teen_13_17: 15,
  adult_18_plus: 21,
};
/** Representative age for the potential estimate; the app only stores a bracket. */
export const ageForBracket = (b: AgeBracket | null): number | null => (b ? AGE_FOR_BRACKET[b] : null);

const SINGLE_DAY = 1;
/** Warm, short coach line under the header. */
export function coachLine(streak: number, sessions: number, goalMet: boolean): string {
  if (sessions === 0) return 'Two minutes of footwork starts your career.';
  if (goalMet) return 'Daily goal met. Everything from here is bonus.';
  if (streak > SINGLE_DAY) return `${streak} days in a row. Your touch is getting sharper.`;
  if (streak === SINGLE_DAY) return 'Day one is in the bank. Come back tomorrow to make it two.';
  return 'Your streak is waiting. One drill today restarts it.';
}

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;
const WEEK_DAYS = 7;
const MS_PER_DAY = 86_400_000;
/** Day letters for the 7-day chart, oldest first, ending today. */
export function weekLabels(now: Date): string[] {
  return Array.from({ length: WEEK_DAYS }, (_, i) => {
    const d = new Date(now.getTime() - (WEEK_DAYS - 1 - i) * MS_PER_DAY);
    return DAY_LETTERS[d.getDay()] as string;
  });
}
