import type { DrillResult } from '../../types/contracts';

/**
 * Pure copy + data helpers for the post-drill celebration and the squad feed.
 * No React here so they are cheap to test.
 */

const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const FRESH_WINDOW_MS = 15 * MS_PER_MINUTE;

const BALANCED_FEET = 0.7;
const VERY_BALANCED_FEET = 0.85;
const BIG_VOLUME = 30;
const STEADY_RHYTHM_CV = 0.25;
const QUICK_SHUTTLE_S = 6;
const EVEN_SPLITS_CV = 0.1;

const finite = (v: number): number => (Number.isFinite(v) ? v : 0);

/** One warm, specific line picked from the session's own numbers. */
export function coachLine(result: DrillResult): string {
  const m = result.metrics;
  if (m.drillType === 'ball_mastery') {
    const touches = Math.round(finite(m.touches));
    if (touches <= 0) return 'Session logged. Come back tomorrow and beat today.';
    const balance = finite(m.footBalance);
    if (touches >= BIG_VOLUME && balance >= BALANCED_FEET) {
      return `${touches} touches, both feet working. That's a real session.`;
    }
    if (touches >= BIG_VOLUME) {
      const weaker = m.leftTouches < m.rightTouches ? 'left' : 'right';
      return `${touches} touches is real volume. Give your ${weaker} foot a few more next time.`;
    }
    if (balance >= VERY_BALANCED_FEET) {
      return `${touches} touches, and both feet shared the work. That balance wins games.`;
    }
    if (finite(m.rhythmCv) <= STEADY_RHYTHM_CV) {
      return `${touches} touches in a steady rhythm. Now add a few more.`;
    }
    return `${touches} touches in the bank. Every rep makes the next one easier.`;
  }
  const seconds = finite(m.totalTimeMs) / MS_PER_SECOND;
  const time = seconds.toFixed(1);
  if (seconds <= 0) return 'Session logged. Come back tomorrow and beat today.';
  if (seconds <= QUICK_SHUTTLE_S) return `${time} s on the shuttle. Sharp turns, that's quick.`;
  if (finite(m.splitCv) <= EVEN_SPLITS_CV) return `${time} s with even legs. Steady beats flashy.`;
  return `${time} s on the shuttle. Tighten the slowest turn and it drops next time.`;
}

/** True when the result just finished (within 15 minutes of `now`, either side for clock skew). */
export function isFreshResult(result: DrillResult, now: Date): boolean {
  const t = Date.parse(result.startedAt);
  if (!Number.isFinite(t)) return false;
  return Math.abs(now.getTime() - t) <= FRESH_WINDOW_MS;
}

/** "just now", "12 min ago", "3 h ago", "2 d ago". */
export function timeAgo(minutes: number): string {
  const m = Math.max(0, Math.round(finite(minutes)));
  if (m < 1) return 'just now';
  if (m < MINUTES_PER_HOUR) return `${m} min ago`;
  const h = Math.floor(m / MINUTES_PER_HOUR);
  if (h < HOURS_PER_DAY) return `${h} h ago`;
  return `${Math.floor(h / HOURS_PER_DAY)} d ago`;
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(finite(ms) / MS_PER_SECOND));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return mins > 0 ? `${mins}:${String(secs).padStart(2, '0')}` : `${total} s`;
}

export interface FeedStat {
  readonly label: string;
  readonly value: string;
}

export interface FeedEntry {
  readonly id: string;
  readonly name: string;
  readonly isMe: boolean;
  readonly when: string;
  readonly drill: string;
  readonly stats: readonly FeedStat[];
  /** Bars for the tiny chart, any scale (normalised when drawn). */
  readonly bars: readonly number[];
  readonly barsLabel: string;
  readonly pb: boolean;
  readonly kudos: number;
  readonly comments: number;
}

/** Demo squad: invented players and numbers, always shown under a "Demo squad" label. */
export const DEMO_FEED: readonly FeedEntry[] = [
  {
    id: 'demo-lina',
    name: 'Lina K.',
    isMe: false,
    when: timeAgo(42),
    drill: 'Ball mastery',
    stats: [
      { label: 'Touches', value: '51' },
      { label: 'OVR', value: '74.2' },
      { label: 'Time', value: '1:00' },
    ],
    bars: [5, 7, 6, 8, 7, 9, 8, 1],
    barsLabel: 'Touches per 7 s',
    pb: true,
    kudos: 12,
    comments: 3,
  },
  {
    id: 'demo-marco',
    name: 'Marco D.',
    isMe: false,
    when: timeAgo(190),
    drill: 'Agility shuttle',
    stats: [
      { label: 'Legs', value: '4' },
      { label: 'OVR', value: '69.8' },
      { label: 'Time', value: '7.9 s' },
    ],
    bars: [2.1, 1.9, 2.0, 1.9],
    barsLabel: 'Split times (s)',
    pb: false,
    kudos: 7,
    comments: 1,
  },
  {
    id: 'demo-jonas',
    name: 'Jonas P.',
    isMe: false,
    when: timeAgo(60 * 26),
    drill: 'Ball mastery',
    stats: [
      { label: 'Touches', value: '38' },
      { label: 'OVR', value: '66.5' },
      { label: 'Time', value: '1:00' },
    ],
    bars: [4, 5, 6, 5, 5, 6, 5, 2],
    barsLabel: 'Touches per 7 s',
    pb: false,
    kudos: 5,
    comments: 0,
  },
  {
    id: 'demo-sofia',
    name: 'Sofia R.',
    isMe: false,
    when: timeAgo(60 * 50),
    drill: 'Agility shuttle',
    stats: [
      { label: 'Legs', value: '4' },
      { label: 'OVR', value: '71.0' },
      { label: 'Time', value: '7.2 s' },
    ],
    bars: [1.9, 1.7, 1.8, 1.8],
    barsLabel: 'Split times (s)',
    pb: true,
    kudos: 9,
    comments: 2,
  },
];

const SPARK_BUCKETS = 8;

/** Touches per time bucket (ball mastery) or split times in seconds (shuttle). */
export function barsForResult(result: DrillResult): { bars: number[]; label: string } {
  const m = result.metrics;
  if (m.drillType === 'agility_shuttle') {
    return { bars: m.splitTimesMs.map((s) => finite(s) / MS_PER_SECOND), label: 'Split times (s)' };
  }
  const total = Math.max(1, finite(m.durationMs));
  const bars = Array.from({ length: SPARK_BUCKETS }, () => 0);
  for (const t of m.touchTimestampsMs) {
    const i = Math.min(SPARK_BUCKETS - 1, Math.max(0, Math.floor((finite(t) / total) * SPARK_BUCKETS)));
    bars[i] = (bars[i] as number) + 1;
  }
  return { bars, label: `Touches per ${Math.max(1, Math.round(total / MS_PER_SECOND / SPARK_BUCKETS))} s` };
}

export interface OwnEntryInput {
  readonly result: DrillResult;
  readonly ovr: number | null;
  readonly now: Date;
  /** Personal best: this session beat every earlier session of the same drill. */
  readonly pb: boolean;
}

/** The player's newest session as the top feed card. */
export function ownFeedEntry({ result, ovr, now, pb }: OwnEntryInput): FeedEntry {
  const m = result.metrics;
  const minutes = (now.getTime() - Date.parse(result.startedAt)) / MS_PER_MINUTE;
  const chart = barsForResult(result);
  const ovrText = ovr === null ? '—' : ovr.toFixed(1);
  const stats: FeedStat[] =
    m.drillType === 'ball_mastery'
      ? [
          { label: 'Touches', value: String(Math.round(finite(m.touches))) },
          { label: 'OVR', value: ovrText },
          { label: 'Time', value: formatDuration(m.durationMs) },
        ]
      : [
          { label: 'Legs', value: String(m.splitTimesMs.length) },
          { label: 'OVR', value: ovrText },
          { label: 'Time', value: `${(finite(m.totalTimeMs) / MS_PER_SECOND).toFixed(1)} s` },
        ];
  return {
    id: 'me',
    name: 'You',
    isMe: true,
    when: Number.isFinite(minutes) ? timeAgo(Math.max(0, minutes)) : 'just now',
    drill: m.drillType === 'ball_mastery' ? 'Ball mastery' : 'Agility shuttle',
    stats,
    bars: chart.bars,
    barsLabel: chart.label,
    pb,
    kudos: 0,
    comments: 0,
  };
}
