import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderNavigator, simulateResult } from './helpers';
import { xpForResult } from '../../domain/progress';
import { coachLine, isFreshResult, timeAgo, barsForResult } from '../../components/feed/feedCopy';
import { weekFigures, weekLine } from '../../components/feed/WeekSummary';
import type { DrillResult } from '../../types/contracts';

const result = (): DrillResult => simulateResult('ball_mastery');

describe('post-drill celebration', () => {
  it('shows the XP earned, the breakdown and a coach line for a fresh result', async () => {
    const r = result();
    const xp = xpForResult(r);
    await renderNavigator({ initialRoute: 'OVRCard', seed: [r] });
    await act(async () => undefined);
    expect(screen.getByTestId('celebrate-xp')).toHaveTextContent(`+${xp.total} XP`);
    expect(screen.getByText(`Session +${xp.base}`)).toBeTruthy();
    expect(screen.getByText(`Performance +${xp.performance}`)).toBeTruthy();
    expect(screen.getByTestId('celebrate-streak')).toHaveTextContent(/1-day streak/);
    expect(screen.getByTestId('celebrate-coach')).toHaveTextContent(coachLine(r));
    // the card is still there below it
    expect(screen.getByTestId('ovr-value')).toBeTruthy();
  });

  it('Continue collapses the celebration and keeps the card', async () => {
    await renderNavigator({ initialRoute: 'OVRCard', seed: [result()] });
    await act(async () => undefined);
    await fireEvent.press(screen.getByTestId('celebrate-continue'));
    expect(screen.queryByTestId('celebrate')).toBeNull();
    expect(screen.queryByTestId('celebrate-continue')).toBeNull();
    expect(screen.getByTestId('ovr-value')).toBeTruthy();
    expect(screen.getByTestId('ovr-share')).toBeTruthy();
  });

  it('does not celebrate an old result', async () => {
    const old: DrillResult = { ...result(), startedAt: new Date(2026, 10, 1, 12).toISOString() };
    await renderNavigator({ initialRoute: 'OVRCard', seed: [old] });
    await act(async () => undefined);
    expect(screen.queryByTestId('celebrate')).toBeNull();
    expect(screen.getByTestId('ovr-value')).toBeTruthy();
  });

  it('keeps the empty state when there is no result', async () => {
    await renderNavigator({ initialRoute: 'OVRCard' });
    expect(screen.getByTestId('ovr-empty')).toBeTruthy();
    expect(screen.queryByTestId('celebrate')).toBeNull();
  });
});

describe('squad feed', () => {
  it('labels the demo squad, puts the player on top and toggles kudos locally', async () => {
    await renderNavigator({ initialRoute: 'GroupSession', seed: [result()] });
    await act(async () => undefined);
    expect(screen.getByTestId('feed-demo-label')).toHaveTextContent('Demo squad');
    expect(screen.getByTestId('feed-card-me')).toBeTruthy();
    expect(screen.getByTestId('feed-card-me')).toHaveTextContent(/You.*just now · Ball mastery/);
    expect(screen.getByTestId('feed-week-line')).toHaveTextContent(/This week: 1 session · \d+ XP · 1-day streak/);

    const count = (): unknown => screen.getByTestId('kudos-count-demo-lina').props.children;
    expect(count()).toBe(12);
    await fireEvent.press(screen.getByTestId('kudos-demo-lina'));
    expect(count()).toBe(13);
    expect(screen.getByTestId('kudos-demo-lina').props.accessibilityState.selected).toBe(true);
    await fireEvent.press(screen.getByTestId('kudos-demo-lina'));
    expect(count()).toBe(12);
  });

  it('shows the feed without the own card when no session exists', async () => {
    await renderNavigator({ initialRoute: 'GroupSession' });
    await act(async () => undefined);
    expect(screen.queryByTestId('feed-card-me')).toBeNull();
    expect(screen.getByTestId('pb-demo-lina')).toBeTruthy();
    expect(screen.getByTestId('feed-week-line')).toHaveTextContent(/no sessions yet/);
  });
});

describe('feed copy helpers', () => {
  const base = result();
  const ball = (touches: number, left: number, right: number, balance: number, cv = 0.4): DrillResult => ({
    ...base,
    metrics: {
      ...(base.metrics as Extract<DrillResult['metrics'], { drillType: 'ball_mastery' }>),
      touches,
      leftTouches: left,
      rightTouches: right,
      footBalance: balance,
      rhythmCv: cv,
    },
  });

  it('praises volume with both feet working', () => {
    expect(coachLine(ball(38, 19, 19, 1))).toBe("38 touches, both feet working. That's a real session.");
  });
  it('points a lopsided session at the weaker foot', () => {
    expect(coachLine(ball(40, 10, 30, 0.33))).toContain('left foot');
  });
  it('handles an empty session without blaming the player', () => {
    expect(coachLine(ball(0, 0, 0, 0))).toMatch(/Come back tomorrow/);
  });
  it('talks about the shuttle time for agility', () => {
    const shuttle: DrillResult = {
      ...base,
      drillType: 'agility_shuttle',
      metrics: {
        drillType: 'agility_shuttle',
        totalTimeMs: 5400,
        splitTimesMs: [1800, 1800, 1800],
        peakSpeedMps: 5,
        meanTurnTimeMs: 300,
        splitCv: 0.05,
        fatigueIndex: 0,
      },
    };
    expect(coachLine(shuttle)).toBe("5.4 s on the shuttle. Sharp turns, that's quick.");
    expect(barsForResult(shuttle).bars).toEqual([1.8, 1.8, 1.8]);
  });
  it('knows what is fresh and formats time ago', () => {
    const now = new Date(base.startedAt);
    expect(isFreshResult(base, now)).toBe(true);
    expect(isFreshResult(base, new Date(now.getTime() + 3_600_000))).toBe(false);
    expect(timeAgo(0)).toBe('just now');
    expect(timeAgo(42)).toBe('42 min ago');
    expect(timeAgo(190)).toBe('3 h ago');
    expect(timeAgo(60 * 50)).toBe('2 d ago');
  });
  it('summarises the week from the shared progress numbers', () => {
    const f = weekFigures([base], new Date(base.startedAt));
    expect(f.sessions).toBe(1);
    expect(f.xp).toBe(xpForResult(base).total);
    expect(weekLine(f)).toBe(`This week: 1 session · ${f.xp} XP · 1-day streak`);
  });
});
