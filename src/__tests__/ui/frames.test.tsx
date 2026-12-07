import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderNavigator, simulateResult } from './helpers';

const ball = simulateResult('ball_mastery');
const NAMES = [
  'rondo-soft', 'strike', 'captain', 'engine', 'pivot', 'volley', 'nutmeg',
  'overlap', 'libero', 'rondo', 'panenka', 'tiki', 'gaffer',
];

async function openFrames() {
  await renderNavigator({ initialRoute: 'OVRCard', seed: [ball] });
  await act(async () => {});
  await fireEvent.press(screen.getByTestId('ovr-frames'));
}

function allText(node: unknown): string {
  const n = node as { children?: unknown[] } | string | null;
  if (typeof n === 'string') return n;
  if (!n || !n.children) return '';
  return n.children.map(allText).join(' ');
}

describe('Frames screen (DD-D1)', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('navigates OVR -> Frames and back', async () => {
    await openFrames();
    expect(screen.getByTestId('screen-frames')).toBeTruthy();
    expect(screen.getByText('PitchIQ Frames')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('nav-back'));
    expect(screen.getByTestId('screen-ovr')).toBeTruthy();
  });

  it('renders all 13 variant cards with the printed Rondo-Soft first', async () => {
    await openFrames();
    for (const n of NAMES) expect(screen.getByTestId(`frame-card-${n}`)).toBeTruthy();
    expect(screen.getAllByText('Rimless · 6-base · no pod')).toHaveLength(2);
    expect(screen.getByText('Half rim · 6-base · strap pod')).toBeTruthy();
    expect(screen.getByTestId('frames-indicator').props.accessibilityLabel).toBe('Frame 1 of 13');
  });

  it('shows the three callouts and says the sensor pod is not live', async () => {
    await openFrames();
    expect(screen.getByText(/prescription clips in behind the shield/)).toBeTruthy();
    expect(screen.getByText(/Stays on through sprints and headers/)).toBeTruthy();
    expect(screen.getByText(/coming 2027/i)).toBeTruthy();
  });

  it('waitlist stores only {variant, at} locally and confirms', async () => {
    await openFrames();
    await fireEvent.press(screen.getByTestId('frames-waitlist'));
    expect(screen.getByTestId('frames-waitlist-done')).toBeTruthy();
    expect(screen.getByText("You're on the list — Rondo-Soft")).toBeTruthy();
    const raw = await AsyncStorage.getItem('pitchiq.framesWaitlist');
    const stored = JSON.parse(raw ?? 'null') as Record<string, string>;
    expect(Object.keys(stored).sort()).toEqual(['at', 'variant']);
    expect(stored.variant).toBe('Rondo-Soft');
    expect(new Date(stored.at ?? '').toISOString()).toBe(stored.at);
  });

  it('has the footnote and never says "protective"', async () => {
    await openFrames();
    expect(screen.getByText('Concept prototype. Not certified eye protection.')).toBeTruthy();
    const text = allText(screen.getByTestId('screen-frames').parent ?? screen.getByTestId('screen-frames'));
    expect(text.length).toBeGreaterThan(100);
    expect(text.toLowerCase()).not.toContain('protective');
    expect(text.toLowerCase()).not.toContain('header-proof');
  });
});
