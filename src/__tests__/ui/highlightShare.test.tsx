import fs from 'fs';
import path from 'path';
import { Share } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { buildShareMessage } from '../../screens/HighlightShareScreen';
import type { Badge, OvrResult } from '../../types/contracts';
import { CAMERA_CONSENT, renderNavigator, simulateResult } from './helpers';

const ball = simulateResult('ball_mastery');
const SRC = path.join(__dirname, '..', '..');
const ADULT = { ageBracket: 'adult_18_plus' as const, consents: [{ ...CAMERA_CONSENT }] };

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(e.name)) out.push(p);
  }
  return out;
}

const sampleOvr: OvrResult = {
  sport: 'soccer',
  position: 'MID',
  ovr: 82.5,
  band: 'standard',
  attributes: {
    pace: 80,
    agility: 84,
    ballControl: 85,
    balance: 81,
    rhythm: 83,
    endurance: 79,
  },
};

const sampleBadges: Badge[] = [
  { id: 'metronome', label: 'Metronome', description: 'Steady rhythm' },
  { id: 'two_footed', label: 'Two-Footed', description: 'Balanced feet' },
  { id: 'engine', label: 'Engine', description: 'High endurance' },
];

describe('buildShareMessage', () => {
  it('includes OVR, band/position, top 2 badges, and squad CTA', () => {
    const msg = buildShareMessage({ ovr: sampleOvr, badges: sampleBadges });
    expect(msg).toBe(
      'My PitchIQ OVR is 82.5 (standard · MID). Badges: Metronome, Two-Footed. Think you can beat it? Join my squad on PitchIQ.',
    );
    expect(msg).not.toContain('Engine');
    expect(msg).not.toMatch(/age|consent|adult|under_13/i);
  });

  it('omits badges clause when no badges are earned and handles null OVR', () => {
    expect(buildShareMessage({ ovr: sampleOvr, badges: [] })).toBe(
      'My PitchIQ OVR is 82.5 (standard · MID). Think you can beat it? Join my squad on PitchIQ.',
    );
    expect(buildShareMessage({ ovr: null, badges: [] })).toBe(
      'Think you can beat it? Join my squad on PitchIQ.',
    );
  });
});

describe('HighlightShareScreen v2', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('mounts ovr-sticker, peak window, and share-card when an OVR exists (UI-2)', async () => {
    await renderNavigator({ initialRoute: 'HighlightShare', seed: [ball], initial: ADULT });
    await waitFor(() => expect(screen.getByTestId('ovr-sticker')).toBeTruthy());
    expect(screen.getByTestId('highlight-window')).toBeTruthy();
    expect(screen.getByTestId('share-card')).toBeTruthy();
    expect(screen.queryByTestId('ffmpeg-command')).toBeNull();
    for (const t of ['instagram_stories', 'instagram_reels', 'tiktok'])
      expect(screen.queryByTestId(`share-${t}`)).toBeNull();
  });

  it('never mounts the sticker without an OVR', async () => {
    await renderNavigator({ initialRoute: 'HighlightShare', initial: ADULT });
    expect(screen.getByTestId('highlight-empty')).toBeTruthy();
    expect(screen.queryByTestId('ovr-sticker')).toBeNull();
    expect(screen.getByTestId('share-card').props.accessibilityState.disabled).toBe(true);
  });

  it('calls Share.share with the card message and shows share-done on Share.sharedAction', async () => {
    const shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    await renderNavigator({ initialRoute: 'HighlightShare', seed: [ball], initial: ADULT });
    await waitFor(() => expect(screen.getByTestId('ovr-sticker')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('share-card'));
    await waitFor(() => expect(screen.getByTestId('share-done')).toHaveTextContent('Shared'));
    expect(shareSpy).toHaveBeenCalledTimes(1);
    const arg = shareSpy.mock.calls[0]?.[0];
    expect(arg?.message).toMatch(/^My PitchIQ OVR is /);
    expect(arg?.message).toContain('Think you can beat it? Join my squad on PitchIQ.');
    expect(arg?.message).not.toMatch(/adult_18_plus|camera_skeletal_tracking/i);
    expect(screen.queryByTestId('share-age-locked')).toBeNull();
  });

  it('does not show share-done when Share.share is dismissed or throws', async () => {
    jest.spyOn(Share, 'share').mockResolvedValueOnce({ action: Share.dismissedAction, activityType: undefined });
    await renderNavigator({ initialRoute: 'HighlightShare', seed: [ball], initial: ADULT });
    await waitFor(() => expect(screen.getByTestId('ovr-sticker')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('share-card'));
    expect(screen.queryByTestId('share-done')).toBeNull();

    jest.spyOn(Share, 'share').mockRejectedValueOnce(new Error('cancelled'));
    await fireEvent.press(screen.getByTestId('share-card'));
    expect(screen.queryByTestId('share-done')).toBeNull();
  });

  it('under-13 sees share-age-locked and disabled share-card button', async () => {
    const shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    await renderNavigator({
      initialRoute: 'HighlightShare',
      seed: [ball],
      initial: { ageBracket: 'under_13', consents: [CAMERA_CONSENT] },
    });
    expect(screen.getByTestId('share-age-locked')).toHaveTextContent(/under-13/);
    expect(screen.getByTestId('share-card').props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId('share-card'));
    expect(shareSpy).not.toHaveBeenCalled();
    expect(screen.queryByTestId('share-done')).toBeNull();
  });

  it('unknown age is locked too', async () => {
    const shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction, activityType: undefined });
    await renderNavigator({ initialRoute: 'HighlightShare', seed: [ball] });
    expect(screen.getByTestId('share-age-locked')).toBeTruthy();
    expect(screen.getByTestId('share-card').props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId('share-card'));
    expect(shareSpy).not.toHaveBeenCalled();
  });

  it('screens and components contain no process.env and no placeholder id', () => {
    const files = [...walk(path.join(SRC, 'screens')), ...walk(path.join(SRC, 'components'))];
    expect(files.length).toBeGreaterThan(5);
    for (const f of files) {
      const text = fs.readFileSync(f, 'utf8');
      expect({ f, hit: /process\.env|demo-app-id|demo-client-key/.test(text) }).toEqual({
        f,
        hit: false,
      });
    }
  });
});
