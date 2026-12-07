import React from 'react';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { CAMERA_CONSENT, renderNavigator } from './helpers';
import { makeClip } from './filmFixture';

jest.mock('../../services/cv/filmClips', () => ({
  getFilmClip: (drill: string) =>
    drill === 'ball_mastery'
      ? { video: 1, clip: jest.requireActual('./filmFixture').makeClip(30) }
      : null,
}));
jest.mock('../../services/cv/MediapipePoseView', () => {
  const { View: MockView } = jest.requireActual('react-native');
  const ReactLib = jest.requireActual('react');
  return {
    MediapipePoseView: () => ReactLib.createElement(MockView, { testID: 'mediapipe-view-stub' }),
  };
});

type FakePlayer = { __emit: (event: string, payload: unknown) => void; play: jest.Mock };
const players = (jest.requireMock('expo-video') as { __players: FakePlayer[] }).__players;

const sel = (id: string): boolean =>
  Boolean(screen.getByTestId(id).props.accessibilityState?.selected);
const disabled = (id: string): boolean =>
  Boolean(screen.getByTestId(id).props.accessibilityState?.disabled);

describe('CombineDrillScreen source picker', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    players.length = 0;
  });
  afterEach(() => jest.useRealTimers());

  it('defaults to Film when the drill has a clip and shows FILM after start', async () => {
    expect(makeClip(2).frames).toHaveLength(2);
    await renderNavigator({ initialRoute: 'Combine', initial: { consents: [CAMERA_CONSENT] } });
    expect(sel('source-film')).toBe(true);
    expect(disabled('source-film')).toBe(false);
    expect(screen.getByTestId('film-video')).toBeTruthy();
    expect(screen.getByTestId('simulate-toggle')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('drill-start'));
    expect(screen.getByTestId('pose-source')).toHaveTextContent('FILM');
    const player = players[players.length - 1]!;
    expect(player.play).toHaveBeenCalled();
    await act(async () => player.__emit('timeUpdate', { currentTime: 0.2 }));
    expect(screen.getByTestId('telemetry-phase')).not.toHaveTextContent('IDLE');
  });

  it('switches between Film, Simulate and Live camera', async () => {
    await renderNavigator({ initialRoute: 'Combine', initial: { consents: [CAMERA_CONSENT] } });
    await fireEvent.press(screen.getByTestId('simulate-toggle'));
    expect(sel('simulate-toggle')).toBe(true);
    expect(screen.queryByTestId('film-video')).toBeNull();
    await fireEvent.press(screen.getByTestId('drill-start'));
    expect(screen.getByTestId('pose-source')).toHaveTextContent('MOCK');

    await fireEvent.press(screen.getByTestId('source-live'));
    expect(sel('source-live')).toBe(true);
    expect(screen.getByTestId('pose-source')).toHaveTextContent('—');
    await fireEvent.press(screen.getByTestId('drill-start'));
    expect(screen.getByTestId('drill-notice')).toHaveTextContent(/Dev Client build/);

    await fireEvent.press(screen.getByTestId('source-film'));
    expect(sel('source-film')).toBe(true);
    // pressing the selected Simulate chip again returns to the default (Film) source
    await fireEvent.press(screen.getByTestId('simulate-toggle'));
    await fireEvent.press(screen.getByTestId('simulate-toggle'));
    expect(sel('source-film')).toBe(true);
  });

  it('disables Film with a note when the selected drill has no clip', async () => {
    await renderNavigator({ initialRoute: 'Combine', initial: { consents: [CAMERA_CONSENT] } });
    await fireEvent.press(screen.getByTestId('drill-option-agility_shuttle'));
    expect(disabled('source-film')).toBe(true);
    expect(screen.getByText('Film clip not added yet')).toBeTruthy();
    expect(sel('source-live')).toBe(true);
    expect(screen.queryByTestId('film-video')).toBeNull();
    await fireEvent.press(screen.getByTestId('source-film'));
    expect(sel('source-film')).toBe(false);
  });
});
