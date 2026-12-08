import { act, fireEvent, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CAMERA_CONSENT, renderNavigator, simulateResult } from './helpers';
import { comboLevel } from '../../components/drillfx/helpers';

jest.mock('../../services/cv/MediapipePoseView', () => {
  const { View: MockView } = jest.requireActual('react-native');
  const ReactLib = jest.requireActual('react');
  return {
    MediapipePoseView: () => ReactLib.createElement(MockView, { testID: 'mediapipe-view-stub' }),
  };
});

async function advance(totalMs: number, chunkMs = 1000) {
  for (let t = 0; t < totalMs; t += chunkMs) {
    await act(async () => {
      jest.advanceTimersByTime(chunkMs);
    });
  }
}

const counterText = () => String(screen.getByTestId('live-counter').props.children);
const fillWidth = () =>
  (screen.getByTestId('drillfx-session-fill').props.style as { width: string }[] | { width: string });
const pctOfFill = (): number => {
  const style = fillWidth();
  const flat = Array.isArray(style) ? Object.assign({}, ...style) : style;
  return Number(String(flat.width).replace('%', ''));
};

describe('drill screen game feel', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('shows the today strip and XP range before the drill, then hides it while running', async () => {
    await renderNavigator({ initialRoute: 'Combine', initial: { consents: [CAMERA_CONSENT] } });
    expect(screen.getByTestId('drillfx-today')).toBeTruthy();
    expect(screen.getByTestId('drillfx-streak')).toHaveTextContent('No streak yet');
    expect(screen.getByTestId('drillfx-xp-range')).toHaveTextContent('Complete this drill: +40\u2013100 XP');
    expect(screen.getByTestId('drillfx-goal-text')).toHaveTextContent('0 / 100 XP');
    await fireEvent.press(screen.getByTestId('simulate-toggle'));
    await fireEvent.press(screen.getByTestId('drill-start'));
    await advance(2000);
    expect(screen.queryByTestId('drillfx-today')).toBeNull();
  });

  it('reads the streak and goal from saved results', async () => {
    await renderNavigator({
      initialRoute: 'Combine',
      initial: { consents: [CAMERA_CONSENT] },
      seed: [simulateResult('ball_mastery')],
    });
    expect(screen.getByTestId('drillfx-streak')).toHaveTextContent('1 day streak');
    expect(screen.getByTestId('drillfx-goal-text')).not.toHaveTextContent('0 / 100 XP');
  });

  it('ball mastery: counter, combo chip, session bar and XP preview follow the live session', async () => {
    await renderNavigator({ initialRoute: 'Combine', initial: { consents: [CAMERA_CONSENT] } });
    await fireEvent.press(screen.getByTestId('drill-option-ball_mastery'));
    await fireEvent.press(screen.getByTestId('simulate-toggle'));
    expect(screen.getByTestId('drillfx-combo')).toBeTruthy();
    expect(screen.getByTestId('drillfx-combo-hint')).toHaveTextContent('10 touches to x2 Combo');
    expect(screen.getByTestId('drillfx-xp')).toHaveTextContent('+40\u2013100 XP');
    expect(screen.queryByTestId('drillfx-legs')).toBeNull();

    await fireEvent.press(screen.getByTestId('drill-start'));
    await advance(15000);
    expect(pctOfFill()).toBeGreaterThan(0);
    expect(screen.getByTestId('drillfx-xp').props.children).toMatch(/^\u2248 \+\d+ XP$/);

    await advance(25000);
    const touches = Number(counterText());
    expect(touches).toBeGreaterThan(0);
    expect(pctOfFill()).toBe(100);
    const level = comboLevel(touches);
    if (level >= 2) {
      expect(screen.getByTestId('drillfx-combo-chip')).toHaveTextContent(`x${level} Combo`);
    } else {
      expect(screen.queryByTestId('drillfx-combo-chip')).toBeNull();
    }
    expect(screen.getByTestId('drillfx-session-track').props.accessibilityValue).toMatchObject({ now: 100 });
  });

  it('encouragement toasts are visual only, non-blocking and at least ~6 s apart', async () => {
    const play = jest.fn().mockReturnValue(false);
    await renderNavigator({
      initialRoute: 'Combine',
      initial: { consents: [CAMERA_CONSENT] },
      cuePlayer: {
        prepare: jest.fn().mockResolvedValue(undefined),
        play,
        stopAll: jest.fn(),
        reassertAudioMode: jest.fn().mockResolvedValue(undefined),
        dispose: jest.fn(),
      },
    });
    await fireEvent.press(screen.getByTestId('simulate-toggle'));
    await fireEvent.press(screen.getByTestId('drill-start'));
    const seenAt: number[] = [];
    let last: string | null = null;
    for (let s = 1; s <= 40; s += 1) {
      await advance(1000);
      const toast = screen.queryByTestId('drillfx-toast');
      const text = toast ? String(toast.props.children?.props?.children ?? toast.props.children) : null;
      if (text && text !== last) seenAt.push(s);
      last = text;
    }
    expect(seenAt.length).toBeGreaterThanOrEqual(1);
    for (let i = 1; i < seenAt.length; i += 1) {
      expect((seenAt[i] as number) - (seenAt[i - 1] as number)).toBeGreaterThanOrEqual(5);
    }
    // the cue player is driven by the drill engine alone; the toast never plays audio of its own
    const cueIds = play.mock.calls.map((c) => c[0]);
    expect(cueIds.every((id) => typeof id === 'string')).toBe(true);
    expect(screen.getByTestId('drill-view-results')).toBeTruthy();
  });

  it('shuttle: six leg segments fill as legs complete', async () => {
    await renderNavigator({ initialRoute: 'Combine', initial: { consents: [CAMERA_CONSENT] } });
    await fireEvent.press(screen.getByTestId('drill-option-agility_shuttle'));
    await fireEvent.press(screen.getByTestId('simulate-toggle'));
    expect(screen.getByTestId('drillfx-legs')).toBeTruthy();
    expect(screen.queryByTestId('drillfx-combo-chip')).toBeNull();
    for (let i = 0; i < 6; i += 1) expect(screen.getByTestId(`drillfx-leg-${i}`)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('drill-start'));
    await advance(40000);
    expect(screen.getByTestId('drill-view-results')).toBeTruthy();
    expect(screen.getByTestId('drillfx-legs').props.accessibilityLabel).toMatch(/Legs completed [1-6] of 6/);
    expect(pctOfFill()).toBe(100);
  });
});

describe('onboarding coach', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('shows the coach bubble and step bar and still reaches Combine', async () => {
    await renderNavigator();
    expect(screen.getByTestId('coach-speech-line')).toHaveTextContent(/Hey! I'm your coach/);
    expect(screen.getByTestId('onboarding-progress').props.accessibilityValue).toMatchObject({ now: 1, max: 3 });

    await fireEvent.changeText(screen.getByTestId('age-year-input'), '2000');
    await fireEvent.changeText(screen.getByTestId('age-month-input'), '6');
    await fireEvent.press(screen.getByTestId('age-continue'));
    expect(screen.getByTestId('onboarding-progress').props.accessibilityValue).toMatchObject({ now: 2 });
    expect(screen.getByTestId('coach-speech-line')).toHaveTextContent(/joint dots/);
    await fireEvent.press(screen.getByTestId('consent-checkbox'));
    await fireEvent.press(screen.getByTestId('consent-accept'));
    expect(screen.getByTestId('onboarding-progress').props.accessibilityValue).toMatchObject({ now: 3 });
    expect(screen.getByTestId('coach-speech-line')).toHaveTextContent(/Pick the voice/);
    await fireEvent.press(screen.getByTestId('onboarding-finish'));
    expect(screen.getByTestId('screen-combine')).toBeTruthy();
  });
});
