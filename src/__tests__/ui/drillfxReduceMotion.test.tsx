import { act, fireEvent, screen } from '@testing-library/react-native';
import * as Reanimated from 'react-native-reanimated';
import { CAMERA_CONSENT, renderNavigator } from './helpers';

jest.mock('react-native-reanimated', () => {
  const base = require('react-native-reanimated/mock');
  const mock = {
    ...base,
    useReducedMotion: jest.fn(() => true),
    withSequence: jest.fn((...v: unknown[]) => v[v.length - 1]),
    withTiming: jest.fn((v: unknown) => v),
    withSpring: jest.fn((v: unknown) => v),
  };
  return { __esModule: true, ...mock, default: base.default ?? base };
});
jest.mock('../../services/cv/MediapipePoseView', () => {
  const { View: MockView } = jest.requireActual('react-native');
  const ReactLib = jest.requireActual('react');
  return {
    MediapipePoseView: () => ReactLib.createElement(MockView, { testID: 'mediapipe-view-stub' }),
  };
});

const withSequence = Reanimated.withSequence as unknown as jest.Mock;

describe('drillfx under reduced motion', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('shows static values and never starts a pop or burst', async () => {
    await renderNavigator({ initialRoute: 'Combine', initial: { consents: [CAMERA_CONSENT] } });
    await fireEvent.press(screen.getByTestId('simulate-toggle'));
    await fireEvent.press(screen.getByTestId('drill-start'));
    withSequence.mockClear();
    for (let i = 0; i < 40; i += 1) {
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
    }
    expect(Number(screen.getByTestId('live-counter').props.children)).toBeGreaterThan(0);
    expect(withSequence).not.toHaveBeenCalled();
    expect(screen.getByTestId('drillfx-xp')).toBeTruthy();
  });
});
