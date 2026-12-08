import { act, fireEvent, screen } from '@testing-library/react-native';
import { summarizeProgress } from '../../domain/progress';
import { buildSeasonPath, computeTrophies, coachLine, weekLabels } from '../../components/career';
import { TABS } from '../../navigation/AppTabs';
import type { DrillResult } from '../../types/contracts';
import { CAMERA_CONSENT, FIXED_NOW, renderNavigator, simulateResult } from './helpers';

const NOW = FIXED_NOW;
const DAY = 86_400_000;

function ball(touches: number, daysAgo = 0): DrillResult {
  const base = simulateResult('ball_mastery');
  if (base.metrics.drillType !== 'ball_mastery') throw new Error('unexpected drill');
  return {
    ...base,
    id: `b-${touches}-${daysAgo}`,
    startedAt: new Date(NOW.getTime() - daysAgo * DAY).toISOString(),
    metrics: { ...base.metrics, touches },
  };
}
function shuttle(totalTimeMs: number, daysAgo = 0): DrillResult {
  const base = simulateResult('agility_shuttle');
  if (base.metrics.drillType !== 'agility_shuttle') throw new Error('unexpected drill');
  return {
    ...base,
    id: `s-${totalTimeMs}-${daysAgo}`,
    startedAt: new Date(NOW.getTime() - daysAgo * DAY).toISOString(),
    metrics: { ...base.metrics, totalTimeMs },
  };
}
const earnedIds = (results: DrillResult[]): string[] =>
  computeTrophies(results, summarizeProgress(results, NOW))
    .filter((t) => t.earned)
    .map((t) => t.id);

describe('career model', () => {
  it('earns nothing with no results and lists six trophies', () => {
    const t = computeTrophies([], summarizeProgress([], NOW));
    expect(t).toHaveLength(6);
    expect(t.every((x) => !x.earned && x.requirement.length > 0)).toBe(true);
  });

  it('earns the first-session, 50-touch and sub-6s shuttle trophies from results', () => {
    expect(earnedIds([ball(10)])).toEqual(['first_session']);
    expect(earnedIds([ball(55)])).toContain('touches_50');
    expect(earnedIds([shuttle(5400)])).toContain('sub6_shuttle');
    expect(earnedIds([shuttle(7200)])).not.toContain('sub6_shuttle');
  });

  it('earns the 3-day streak and daily goal trophies', () => {
    const run = [ball(40, 2), ball(40, 1), ball(40, 0), shuttle(5200, 0)];
    const ids = earnedIds(run);
    expect(ids).toContain('streak_3');
    expect(ids).toContain('daily_goal');
  });

  it('marks level 3 once total XP passes 250', () => {
    const many = Array.from({ length: 6 }, (_, i) => ball(40, i));
    expect(earnedIds(many)).toContain('level_3');
  });

  it('path: first node is next when empty, shuttle is next after ball mastery, future nodes are locked', () => {
    const empty = buildSeasonPath([]);
    expect(empty[0]?.state).toBe('next');
    expect(empty.slice(2).every((n) => n.state === 'locked' && n.sub === 'Concept preview')).toBe(true);
    const some = buildSeasonPath([ball(20)]);
    expect(some[0]?.state).toBe('done');
    expect(some[1]?.state).toBe('next');
    const both = buildSeasonPath([ball(20, 3), shuttle(7000, 0)]);
    expect(both.filter((n) => n.state === 'next')).toHaveLength(1);
    expect(both[0]?.state).toBe('next');
  });

  it('copy and week labels', () => {
    expect(coachLine(3, 4, false)).toContain('3 days in a row');
    expect(coachLine(0, 0, false)).toContain('starts your career');
    const labels = weekLabels(NOW);
    expect(labels).toHaveLength(7);
    expect(labels[6]).toBe('S'); // 2026-11-22 is a Sunday
  });
});

describe('Home screen', () => {
  it('is the first tab', () => {
    expect(TABS[0]?.id).toBe('home');
    expect(TABS[0]?.route).toBe('Home');
  });

  it('empty state shows level 1, grey streak, pulsing first node and a CTA that opens the Combine', async () => {
    await renderNavigator({ initialRoute: 'Home', initial: { ageBracket: 'teen_13_17', consents: [CAMERA_CONSENT] } });
    await act(async () => undefined);
    expect(screen.getByTestId('screen-home')).toBeTruthy();
    expect(screen.getByTestId('tab-home')).toBeTruthy();
    expect(screen.getByTestId('home-level').props.children).toBeTruthy();
    expect(screen.getByText('Lv 1 · Trialist')).toBeTruthy();
    expect(screen.getByTestId('home-xp-text')).toHaveTextContent('0 / 100 XP');
    expect(screen.getByTestId('home-streak-empty')).toHaveTextContent('Start a streak today');
    expect(screen.getByTestId('home-path-ball_mastery')).toBeTruthy();
    expect(screen.getByTestId('home-path-weak_foot_wall')).toBeDisabled();
    expect(screen.getByTestId('home-start-next')).toBeTruthy();
    expect(screen.getByTestId('home-trophy-count')).toHaveTextContent('0 of 6 earned');
    await fireEvent.press(screen.getByTestId('home-cta'));
    await act(async () => undefined);
    expect(screen.queryByTestId('home-cta')).toBeNull();
    expect(screen.getByTestId('drill-start')).toBeTruthy();
  });

  it('tapping the Start bubble opens the Combine', async () => {
    await renderNavigator({ initialRoute: 'Home', initial: { ageBracket: 'teen_13_17', consents: [CAMERA_CONSENT] } });
    await act(async () => undefined);
    await fireEvent.press(screen.getByTestId('home-start-next'));
    await act(async () => undefined);
    expect(screen.getByTestId('drill-start')).toBeTruthy();
  });

  it('with sessions it shows the streak, trophies and the next drill', async () => {
    await renderNavigator({
      initialRoute: 'Home',
      initial: { ageBracket: 'teen_13_17', consents: [CAMERA_CONSENT] },
      seed: [ball(45, 1), ball(45, 0)],
    });
    await act(async () => undefined);
    expect(screen.getByTestId('home-streak-days')).toHaveTextContent('2');
    expect(screen.getByTestId('home-sessions')).toHaveTextContent('2');
    expect(screen.getByTestId('home-cta')).toHaveTextContent(/next up: 5-10-5 shuttle/i);
  });
});
