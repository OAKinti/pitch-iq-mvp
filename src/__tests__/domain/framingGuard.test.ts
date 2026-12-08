import { DEFAULT_FRAMING_OPTIONS, createFramingGuard } from '../../domain/drills/framingGuard';
import { createBallMasteryEngine } from '../../domain/drills/ballMastery';
import { createAgilityShuttleEngine } from '../../domain/drills/agilityShuttle';
import { createMockPoseStream, generateFrames } from '../../domain/mock/mockPoseGenerator';
import { count, drive, driveFrames } from './helpers';
import type { PoseFrame } from '../../types/contracts';

function hide(frames: PoseFrame[], windows: [number, number][]): PoseFrame[] {
  return frames.map((f) =>
    windows.some(([a, b]) => f.timestampMs >= a && f.timestampMs < b)
      ? { ...f, landmarks: f.landmarks.map((l) => ({ ...l, visibility: 0 })) }
      : f,
  );
}

describe('framing guard hysteresis', () => {
  const mk = () => createFramingGuard(DEFAULT_FRAMING_OPTIONS);

  it('ignores a dropout shorter than 1 s', () => {
    const g = mk();
    expect(g.observe(0, true, true).action).toBe('process');
    expect(g.observe(100, false, true).action).toBe('skip');
    expect(g.observe(900, false, true).action).toBe('skip');
    expect(g.observe(950, true, true).action).toBe('process');
    // the low timer restarted: another short dropout still does not enter
    expect(g.observe(1000, false, true).action).toBe('skip');
    expect(g.observe(1900, false, true).action).toBe('skip');
  });

  it('enters after 1 s low, leaves after 400 ms good, cues paired', () => {
    const g = mk();
    g.observe(0, false, true);
    const enter = g.observe(1000, false, true);
    expect(enter).toEqual({ action: 'enter', queueOutOfFrameCue: true, queueBackInFrameCue: false });
    expect(g.observe(1100, false, true).action).toBe('skip');
    expect(g.observe(1200, true, true).action).toBe('skip');
    expect(g.observe(1300, false, true).action).toBe('skip'); // flicker restarts the good timer
    expect(g.observe(1400, true, true).action).toBe('skip');
    expect(g.observe(1800, true, true)).toEqual({
      action: 'leave',
      queueOutOfFrameCue: false,
      queueBackInFrameCue: true,
    });
    expect(g.observe(1900, true, true).action).toBe('process');
  });

  it('rate-limits out_of_frame cues to once per 12 s and suppresses unpaired back_in_frame', () => {
    const g = mk();
    g.observe(0, false, true);
    expect(g.observe(1000, false, true).queueOutOfFrameCue).toBe(true);
    g.observe(1100, true, true);
    expect(g.observe(1500, true, true).queueBackInFrameCue).toBe(true);
    g.observe(2000, false, true);
    const second = g.observe(3000, false, true);
    expect(second.action).toBe('enter');
    expect(second.queueOutOfFrameCue).toBe(false);
    g.observe(3100, true, true);
    expect(g.observe(3500, true, true)).toMatchObject({ action: 'leave', queueBackInFrameCue: false });
    g.observe(14_000, false, true);
    expect(g.observe(15_000, false, true).queueOutOfFrameCue).toBe(true);
  });

  it('never enters while idle (canEnter=false) and reset clears state', () => {
    const g = mk();
    expect(g.observe(0, false, false).action).toBe('skip');
    expect(g.observe(5000, false, false).action).toBe('skip');
    g.observe(6000, false, true);
    g.observe(7000, false, true);
    g.reset();
    expect(g.observe(7100, true, true).action).toBe('process');
  });
});

describe('engines use the grace window', () => {
  it('ball mastery: a 500 ms dropout during play emits no cue and keeps the phase', () => {
    const engine = createBallMasteryEngine();
    const stream = createMockPoseStream({ scenario: 'ball_mastery', outOfFrameWindowMs: [8000, 8500] });
    const { snapshots, cues } = drive(engine, stream);
    expect(snapshots.some((s) => s.phase === 'out_of_frame')).toBe(false);
    expect(count(cues, 'out_of_frame')).toBe(0);
    expect(count(cues, 'back_in_frame')).toBe(0);
  });

  it('ball mastery: thresholds are configurable', () => {
    const engine = createBallMasteryEngine({ outOfFrameEnterMs: 200, outOfFrameExitMs: 100 });
    const stream = createMockPoseStream({ scenario: 'ball_mastery', outOfFrameWindowMs: [8000, 8500] });
    const { cues } = drive(engine, stream);
    expect(count(cues, 'out_of_frame')).toBe(1);
    expect(count(cues, 'back_in_frame')).toBe(1);
  });

  it('agility shuttle: a 500 ms dropout emits no cue', () => {
    const engine = createAgilityShuttleEngine();
    const stream = createMockPoseStream({ scenario: 'agility_shuttle', outOfFrameWindowMs: [2500, 3000] });
    const { snapshots, cues } = drive(engine, stream, 1500);
    expect(snapshots.some((s) => s.phase === 'out_of_frame')).toBe(false);
    expect(count(cues, 'out_of_frame')).toBe(0);
  });

  it('reset clears the guard', () => {
    const engine = createBallMasteryEngine();
    drive(engine, createMockPoseStream({ scenario: 'ball_mastery', outOfFrameWindowMs: [8000, 9600] }));
    engine.reset();
    const { cues } = drive(
      engine,
      createMockPoseStream({ scenario: 'ball_mastery', outOfFrameWindowMs: [8000, 9600] }),
    );
    expect(count(cues, 'out_of_frame')).toBe(1);
  });
});

describe('engines suppress repeated out_of_frame cues (12 s limit) and unpaired back_in_frame', () => {
  const windows: [number, number][] = [
    [8000, 9500],
    [11_000, 12_500],
  ];

  it('ball mastery', () => {
    const frames = hide(generateFrames({ scenario: 'ball_mastery' }, 600), windows);
    const { cues, snapshots } = driveFrames(createBallMasteryEngine(), frames);
    expect(snapshots.filter((s) => s.phase === 'out_of_frame').length).toBeGreaterThan(0);
    expect(count(cues, 'out_of_frame')).toBe(1);
    expect(count(cues, 'back_in_frame')).toBe(1);
  });

  it('agility shuttle', () => {
    const frames = hide(generateFrames({ scenario: 'agility_shuttle' }, 300), [
      [2000, 3500],
      [4500, 6000],
    ]);
    const { cues, snapshots } = driveFrames(createAgilityShuttleEngine(), frames);
    expect(snapshots.filter((s) => s.phase === 'out_of_frame').length).toBeGreaterThan(0);
    expect(count(cues, 'out_of_frame')).toBe(1);
    expect(count(cues, 'back_in_frame')).toBe(1);
  });
});
