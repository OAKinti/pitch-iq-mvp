import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { FilmStage } from '../../components/FilmStage';
import type { PoseSourceProvider } from '../../services/cv';
import { makeClip } from './filmFixture';

type FakePlayer = {
  currentTime: number;
  play: jest.Mock;
  pause: jest.Mock;
  loop: boolean;
  muted: boolean;
  timeUpdateEventInterval: number;
  __emit: (event: string, payload: unknown) => void;
};
const players = (jest.requireMock('expo-video') as { __players: FakePlayer[] }).__players;

const clip = makeClip(12);
const fakeProvider = (): PoseSourceProvider & { ingest: jest.Mock } =>
  ({ kind: 'mediapipe', ingest: jest.fn(), start: jest.fn(), stop: jest.fn() }) as never;

function ui(provider: PoseSourceProvider | null, running: boolean) {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <FilmStage video={1} clip={clip} provider={provider} running={running} frame={null} />
    </SafeAreaProvider>
  );
}

describe('FilmStage', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    players.length = 0;
  });
  afterEach(() => jest.useRealTimers());

  it('configures the player muted + looping and uses the clip aspect ratio', async () => {
    await render(ui(null, false));
    const p = players[0]!;
    expect(p.loop).toBe(true);
    expect(p.muted).toBe(true);
    expect(p.timeUpdateEventInterval).toBeCloseTo(0.033);
    expect(p.play).not.toHaveBeenCalled();
    expect(screen.getByTestId('film-stage').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ aspectRatio: 640 / 480 })]),
    );
  });

  it('ingests frames from timeUpdate events and the rAF fallback, then resets on stop', async () => {
    const provider = fakeProvider();
    const view = await render(ui(provider, true));
    const p = players[0]!;
    expect(p.play).toHaveBeenCalledTimes(1);

    await act(async () => p.__emit('timeUpdate', { currentTime: 0.1 }));
    expect(provider.ingest).toHaveBeenCalledTimes(4); // ts 0, 33, 66, 99
    const first = provider.ingest.mock.calls[0]![0];
    expect(first.timestampMs).toBe(0);
    expect(first.landmarks).toHaveLength(33);

    // Sparse events: the rAF poll reads currentTime itself.
    p.currentTime = 0.2;
    await act(async () => {
      jest.advanceTimersByTime(40);
    });
    expect(provider.ingest.mock.calls.length).toBeGreaterThan(4);
    const afterPoll = provider.ingest.mock.calls.length;

    await view.rerender(ui(provider, false));
    expect(p.pause).toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(100);
    });
    expect(provider.ingest).toHaveBeenCalledTimes(afterPoll); // no ingestion once stopped

    // Restart: cursor was reset so the first frames are delivered again from the start.
    p.currentTime = 0;
    await view.rerender(ui(provider, true));
    await act(async () => p.__emit('timeUpdate', { currentTime: 0.05 }));
    expect(provider.ingest.mock.calls[afterPoll]![0].timestampMs).toBe(0);
  });

  it('does nothing while running without a provider', async () => {
    await render(ui(null, true));
    expect(players[0]!.play).not.toHaveBeenCalled();
  });
});
