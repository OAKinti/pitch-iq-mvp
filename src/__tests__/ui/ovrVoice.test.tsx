import { act, fireEvent, screen } from '@testing-library/react-native';
import { createAudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import type { VoiceCoach } from '../../services';
import { createVoiceCoach } from '../../services/voice/voiceCoach';
import type { Debrief } from '../../types/contracts';
import { renderNavigator, simulateResult } from './helpers';

const ball = simulateResult('ball_mastery');
const createPlayer = createAudioPlayer as unknown as jest.Mock;
const speak = Speech.speak as unknown as jest.Mock;
const stopSpeech = Speech.stop as unknown as jest.Mock;

const debriefOf = (over: Partial<Debrief>): Debrief => ({
  text: 'Great touches today.',
  audioUri: null,
  source: 'template',
  ttsChars: 20,
  estimatedCostUsd: 0,
  ...over,
});
const voiceWith = (d: Debrief): VoiceCoach => ({
  ...createVoiceCoach({ persona: 'captain', transport: null }),
  debrief: async () => d,
});
const lastPlayer = () => createPlayer.mock.results.at(-1)?.value as {
  play: jest.Mock;
  pause: jest.Mock;
  remove: jest.Mock;
};

beforeEach(() => {
  createPlayer.mockClear();
  speak.mockClear();
  stopSpeech.mockClear();
});

describe('OVR card coach voice (DD-S3)', () => {
  it('plays the ElevenLabs clip when the debrief has an audioUri, without speaking', async () => {
    await renderNavigator({
      initialRoute: 'OVRCard',
      seed: [ball],
      voiceCoach: voiceWith(debriefOf({ audioUri: 'https://x.test/clip.mp3', source: 'haiku' })),
    });
    await act(async () => undefined);
    expect(createPlayer).toHaveBeenCalledWith({ uri: 'https://x.test/clip.mp3' });
    expect(lastPlayer().play).toHaveBeenCalledTimes(1);
    expect(speak).not.toHaveBeenCalled();
  });

  it('speaks the text with the persona voice when there is no audio', async () => {
    await renderNavigator({
      initialRoute: 'OVRCard',
      seed: [ball],
      voiceCoach: voiceWith(debriefOf({})),
      initial: { persona: 'hype' },
    });
    await act(async () => undefined);
    expect(speak).toHaveBeenCalledTimes(1);
    expect(speak).toHaveBeenCalledWith(
      'Great touches today.',
      expect.objectContaining({ rate: 1.12, pitch: 1.15 }),
    );
    expect(createPlayer).not.toHaveBeenCalled();
  });

  it('Demo Mode template debrief is spoken', async () => {
    await renderNavigator({ initialRoute: 'OVRCard', seed: [ball] });
    await act(async () => undefined);
    expect(speak).toHaveBeenCalled();
  });

  it('falls back to speech when the clip player cannot be created', async () => {
    createPlayer.mockImplementationOnce(() => {
      throw new Error('no audio');
    });
    await renderNavigator({
      initialRoute: 'OVRCard',
      seed: [ball],
      voiceCoach: voiceWith(debriefOf({ audioUri: 'https://x.test/clip.mp3' })),
    });
    await act(async () => undefined);
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('the replay button plays again; nothing speaks before a debrief exists', async () => {
    await renderNavigator({
      initialRoute: 'OVRCard',
      seed: [ball],
      voiceCoach: voiceWith(debriefOf({ audioUri: 'https://x.test/clip.mp3' })),
    });
    await act(async () => undefined);
    await fireEvent.press(screen.getByTestId('debrief-replay'));
    expect(createPlayer).toHaveBeenCalledTimes(2);
    expect(createPlayer.mock.results[0]?.value.remove).toHaveBeenCalled(); // first clip released
    expect(lastPlayer().play).toHaveBeenCalledTimes(1);
  });

  it('no replay button and no sound while the coach is still reviewing', async () => {
    const pending = {
      ...createVoiceCoach({ persona: 'captain', transport: null }),
      debrief: () => new Promise<Debrief>(() => undefined),
    };
    await renderNavigator({ initialRoute: 'OVRCard', seed: [ball], voiceCoach: pending });
    await act(async () => undefined);
    expect(screen.queryByTestId('debrief-replay')).toBeNull();
    expect(speak).not.toHaveBeenCalled();
    expect(createPlayer).not.toHaveBeenCalled();
  });

  it('stops audio and speech on unmount', async () => {
    const view = await renderNavigator({
      initialRoute: 'OVRCard',
      seed: [ball],
      voiceCoach: voiceWith(debriefOf({ audioUri: 'https://x.test/clip.mp3' })),
    });
    await act(async () => undefined);
    const player = lastPlayer();
    stopSpeech.mockClear();
    await view.unmount();
    expect(player.pause).toHaveBeenCalled();
    expect(player.remove).toHaveBeenCalled();
    expect(stopSpeech).toHaveBeenCalled();
  });
});
