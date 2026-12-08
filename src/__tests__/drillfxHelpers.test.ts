import {
  XP_RANGE_TEXT,
  comboLevel,
  comboMeter,
  crossedMilestone,
  legSegments,
  milestoneLabel,
  sessionProgress,
  toastFor,
  touchesToNextCombo,
  xpPreview,
} from '../components/drillfx/helpers';

describe('drillfx combo helpers', () => {
  it('climbs one multiplier level every 10 touches', () => {
    expect([0, 9, 10, 19, 20, 35, 40].map(comboLevel)).toEqual([1, 1, 2, 2, 3, 4, 5]);
  });

  it('is safe on bad input', () => {
    expect(comboLevel(Number.NaN)).toBe(1);
    expect(comboLevel(-5)).toBe(1);
    expect(comboMeter(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('reports the meter and touches to the next combo', () => {
    expect(comboMeter(0)).toBe(0);
    expect(comboMeter(5)).toBe(0.5);
    expect(comboMeter(10)).toBe(0);
    expect(touchesToNextCombo(0)).toBe(10);
    expect(touchesToNextCombo(7)).toBe(3);
    expect(touchesToNextCombo(10)).toBe(10);
  });

  it('labels exact milestones only', () => {
    expect(milestoneLabel(9)).toBeNull();
    expect(milestoneLabel(10)).toBe('Nice rhythm!');
    expect(milestoneLabel(20)).toBe('On fire!');
    expect(milestoneLabel(30)).toBe('Unstoppable!');
    expect(milestoneLabel(40)).toBe('Elite touch!');
    expect(milestoneLabel(50)).toBe('Legend run!');
    expect(milestoneLabel(15)).toBeNull();
    expect(milestoneLabel(0)).toBeNull();
  });

  it('catches a milestone even when the counter jumps past it', () => {
    expect(crossedMilestone(8, 9)).toBeNull();
    expect(crossedMilestone(9, 10)).toEqual({ count: 10, label: 'Nice rhythm!' });
    expect(crossedMilestone(9, 12)).toEqual({ count: 10, label: 'Nice rhythm!' });
    expect(crossedMilestone(8, 21)).toEqual({ count: 20, label: 'On fire!' });
    expect(crossedMilestone(10, 10)).toBeNull();
    expect(crossedMilestone(12, 5)).toBeNull(); // a reset is not a milestone
  });

  it('fills shuttle leg segments', () => {
    expect(legSegments(0)).toEqual([false, false, false, false, false, false]);
    expect(legSegments(2).filter(Boolean)).toHaveLength(2);
    expect(legSegments(9).every(Boolean)).toBe(true);
    expect(legSegments(3, 4)).toHaveLength(4);
  });
});

describe('drillfx session progress and XP preview', () => {
  it('uses time for ball mastery and legs for the shuttle', () => {
    expect(sessionProgress('ball_mastery', 15000, 12)).toBeCloseTo(0.5);
    expect(sessionProgress('ball_mastery', 99000, 12)).toBe(1);
    expect(sessionProgress('agility_shuttle', 20000, 3)).toBeCloseTo(0.5);
    expect(sessionProgress('agility_shuttle', 0, 0, true)).toBe(1);
  });

  it('keeps the XP preview inside the real 40-100 range', () => {
    expect(XP_RANGE_TEXT).toBe('+40\u2013100 XP');
    expect(xpPreview('ball_mastery', 0, 0)).toBe(40);
    expect(xpPreview('ball_mastery', 40, 1)).toBeGreaterThan(40);
    expect(xpPreview('ball_mastery', 4000, 1)).toBeLessThanOrEqual(100);
    expect(xpPreview('agility_shuttle', 6, 1)).toBeLessThanOrEqual(100);
    expect(xpPreview('agility_shuttle', Number.NaN, Number.NaN)).toBe(40);
  });
});

describe('drillfx encouragement picker', () => {
  it('stays quiet at the very start', () => {
    expect(toastFor('ball_mastery', 0, 0, new Set())).toBeNull();
  });

  it('shows each line once and skips lines made stale by a later one', () => {
    const shown = new Set<string>();
    const first = toastFor('ball_mastery', 6, 0.2, shown);
    expect(first?.key).toBe('start');
    first?.consumes.forEach((k) => shown.add(k));
    expect(toastFor('ball_mastery', 8, 0.25, shown)).toBeNull();
    const jump = toastFor('ball_mastery', 24, 0.85, shown);
    expect(jump?.key).toBe('late');
    expect(jump?.consumes).toEqual(['half', 'late']);
  });

  it('has shuttle lines tied to legs', () => {
    expect(toastFor('agility_shuttle', 0, 0, new Set())).toBeNull();
    expect(toastFor('agility_shuttle', 1, 0.17, new Set())?.key).toBe('leg1');
    expect(toastFor('agility_shuttle', 5, 0.83, new Set())?.key).toBe('late');
  });
});
