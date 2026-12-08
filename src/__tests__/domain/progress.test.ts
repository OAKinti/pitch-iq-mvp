import {
  DEFAULT_DAILY_GOAL,
  LEVEL_TITLES,
  bestStreakDays,
  dailyGoalProgress,
  levelFromXp,
  levelSize,
  levelTitle,
  localDay,
  potentialOvr,
  streakDays,
  summarizeProgress,
  xpForResult,
} from '../../domain/progress';
import type { AgilityShuttleMetrics, BallMasteryMetrics, DrillResult } from '../../types/contracts';

// Local noon on a given day offset from Dec 8 2026, so time zones never shift the day.
const day = (offset: number, hour = 12): Date => new Date(2026, 11, 8 + offset, hour, 0, 0);
const NOW = day(0, 18);

const ball = (over: Partial<BallMasteryMetrics> = {}): BallMasteryMetrics => ({
  drillType: 'ball_mastery',
  touches: 40,
  leftTouches: 20,
  rightTouches: 20,
  touchesPerMinute: 80,
  rhythmCv: 0,
  footBalance: 1,
  hipSway: 0.02,
  touchTimestampsMs: [],
  durationMs: 30_000,
  ...over,
});

const shuttle = (over: Partial<AgilityShuttleMetrics> = {}): AgilityShuttleMetrics => ({
  drillType: 'agility_shuttle',
  totalTimeMs: 5000,
  splitTimesMs: [1600, 1700, 1700],
  peakSpeedMps: 6,
  meanTurnTimeMs: 300,
  splitCv: 0,
  fatigueIndex: 0,
  ...over,
});

let seq = 0;
const result = (at: Date, metrics: DrillResult['metrics'] = ball()): DrillResult => ({
  id: `r${seq++}`,
  sport: 'soccer',
  drillType: metrics.drillType,
  startedAt: at.toISOString(),
  metrics,
});

describe('xpForResult', () => {
  it('gives 100 XP for a perfect ball-mastery drill and 40 for turning up', () => {
    expect(xpForResult(result(NOW, ball()))).toEqual({ base: 40, performance: 60, total: 100 });
    const empty = ball({ touches: 0, rhythmCv: 1, footBalance: 0 });
    expect(xpForResult(result(NOW, empty)).total).toBe(40);
  });

  it('treats non-finite metrics as zero', () => {
    const bad = ball({ touches: Number.NaN, rhythmCv: Number.POSITIVE_INFINITY, footBalance: Number.NaN });
    // rhythm term: 1 - 0 = 1 -> 0.2 * 60 = 12
    expect(xpForResult(result(NOW, bad)).performance).toBe(12);
  });

  it('scores the shuttle on time and consistency', () => {
    expect(xpForResult(result(NOW, shuttle())).total).toBe(100);
    expect(xpForResult(result(NOW, shuttle({ totalTimeMs: 9000, splitCv: 0.5 }))).total).toBe(40);
    expect(xpForResult(result(NOW, shuttle({ totalTimeMs: 0, splitCv: 0 }))).performance).toBe(15);
    expect(xpForResult(result(NOW, shuttle({ totalTimeMs: 7000 }))).performance).toBe(Math.round((0.5 * 0.75 + 0.25) * 60));
  });
});

describe('levels', () => {
  it('grows level size by 50 each level', () => {
    expect(levelSize(1)).toBe(100);
    expect(levelSize(2)).toBe(150);
    expect(levelSize(0)).toBe(100);
    expect(levelSize(3.7)).toBe(200);
  });

  it('computes level and progress from total XP', () => {
    expect(levelFromXp(0)).toMatchObject({ level: 1, intoLevel: 0, levelSize: 100, progress: 0 });
    expect(levelFromXp(99)).toMatchObject({ level: 1, intoLevel: 99 });
    expect(levelFromXp(100)).toMatchObject({ level: 2, intoLevel: 0, levelSize: 150 });
    expect(levelFromXp(325)).toMatchObject({ level: 3, intoLevel: 75, progress: 75 / 200 });
    expect(levelFromXp(-5).totalXp).toBe(0);
    expect(levelFromXp(Number.NaN).level).toBe(1);
  });

  it('names levels in bands of two and caps at the last title', () => {
    expect(levelTitle(1)).toBe('Trialist');
    expect(levelTitle(2)).toBe('Trialist');
    expect(levelTitle(3)).toBe('Academy');
    expect(levelTitle(0)).toBe('Trialist');
    expect(levelTitle(99)).toBe(LEVEL_TITLES[LEVEL_TITLES.length - 1]);
  });
});

describe('streaks', () => {
  it('counts consecutive days ending today', () => {
    const rs = [result(day(0)), result(day(-1)), result(day(-1, 9)), result(day(-2)), result(day(-4))];
    expect(streakDays(rs, NOW)).toBe(3);
  });

  it('keeps a streak alive through the day after the last session', () => {
    expect(streakDays([result(day(-1)), result(day(-2))], NOW)).toBe(2);
    expect(streakDays([result(day(-2))], NOW)).toBe(0);
    expect(streakDays([], NOW)).toBe(0);
  });

  it('ignores results with unparseable dates', () => {
    const broken: DrillResult = { ...result(day(0)), startedAt: 'not a date' };
    expect(streakDays([broken], NOW)).toBe(0);
    expect(bestStreakDays([broken])).toBe(0);
  });

  it('finds the best run anywhere in history', () => {
    const rs = [day(-10), day(-9), day(-8), day(-7), day(-3), day(-2), day(0)].map((d) => result(d));
    expect(bestStreakDays(rs)).toBe(4);
    expect(bestStreakDays([])).toBe(0);
  });

  it('localDay is stable within a local day', () => {
    expect(localDay(day(0, 0))).toBe(localDay(day(0, 23)));
    expect(localDay(day(1, 0)) - localDay(day(0, 23))).toBe(1);
  });
});

describe('daily goal', () => {
  it('sums only today and caps progress at 1', () => {
    const rs = [result(day(0)), result(day(-1))];
    expect(dailyGoalProgress(rs, NOW)).toEqual({ goal: DEFAULT_DAILY_GOAL, earned: 100, progress: 1, met: true });
    expect(dailyGoalProgress(rs, NOW, 150)).toMatchObject({ earned: 100, met: false });
    expect(dailyGoalProgress(rs, NOW, 150).progress).toBeCloseTo(2 / 3);
    expect(dailyGoalProgress([], NOW, 0)).toEqual({ goal: 1, earned: 0, progress: 0, met: false });
  });
});

describe('summarizeProgress', () => {
  it('rolls everything up, with a 7-day XP strip oldest first', () => {
    const broken: DrillResult = { ...result(day(0)), startedAt: 'nope' };
    const rs = [result(day(0)), result(day(-1)), result(day(-6)), result(day(-7)), result(day(1)), broken];
    const s = summarizeProgress(rs, NOW);
    expect(s.sessions).toBe(6);
    expect(s.totalXp).toBe(600);
    expect(s.level.level).toBe(4); // 100 + 150 + 200 = 450 -> level 4 with 150 in
    expect(s.level.intoLevel).toBe(150);
    // day(-7) is outside the strip, day(+1) is in the future, the broken date is skipped
    expect(s.week).toEqual([100, 0, 0, 0, 0, 100, 100]);
    expect(s.streakDays).toBe(2);
    expect(s.today.goal).toBe(DEFAULT_DAILY_GOAL);
    expect(summarizeProgress([], NOW, 50).today.goal).toBe(50);
  });
});

describe('potentialOvr', () => {
  it('gives young, new players more headroom and caps at 99', () => {
    expect(potentialOvr(60, 13, 0)).toBe(78); // 4 + 10 + 4
    expect(potentialOvr(60, 30, 50)).toBe(64);
    expect(potentialOvr(60, null, 25)).toBe(Math.round(60 + 4 + 5 + 2));
    expect(potentialOvr(60, Number.NaN, 0)).toBe(Math.round(60 + 4 + 5 + 4));
    expect(potentialOvr(97, 13, 0)).toBe(99);
    expect(potentialOvr(Number.NaN, 20, 100)).toBe(Math.round(0 + 4 + 3));
    expect(potentialOvr(150, 20, 0)).toBe(99);
  });
});
