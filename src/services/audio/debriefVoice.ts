import type { CoachPersona, Debrief } from '../../types/contracts';
import { CUE_AUDIO_MODE } from './cuePlayer';
import { createCoachSpeech, type CoachSpeech } from './speech';

export interface DebriefAudioPlayer {
  play(): void;
  pause(): void;
  remove(): void;
  addListener?(event: string, cb: (status: unknown) => void): { remove(): void } | undefined;
}

export interface DebriefVoiceDeps {
  createPlayer(uri: string): DebriefAudioPlayer;
  setAudioMode(mode: Record<string, unknown>): Promise<void>;
}

export interface DebriefVoice {
  /** Plays the ElevenLabs clip when there is one, otherwise speaks the text. Returns false when nothing could start. */
  play(debrief: Debrief, persona: CoachPersona): boolean;
  stop(): void;
}

function defaultDeps(): DebriefVoiceDeps {
  return {
    createPlayer: (uri) => {
      const { createAudioPlayer } = require('expo-audio') as typeof import('expo-audio');
      return createAudioPlayer({ uri }) as unknown as DebriefAudioPlayer;
    },
    setAudioMode: (mode) => {
      const { setAudioModeAsync } = require('expo-audio') as typeof import('expo-audio');
      return setAudioModeAsync(mode as unknown as Parameters<typeof setAudioModeAsync>[0]);
    },
  };
}

const safe = (fn: () => unknown): void => {
  try {
    const r = fn();
    if (r && typeof (r as Promise<unknown>).catch === 'function') {
      (r as Promise<unknown>).catch(() => undefined);
    }
  } catch {
    /* voice never throws into the UI */
  }
};

/** Debrief voice (Tier 2 clip first, device speech otherwise). Free fallback: ECON-1 is untouched. */
export function createDebriefVoice(opts: { speech?: CoachSpeech; deps?: DebriefVoiceDeps } = {}): DebriefVoice {
  const speech = opts.speech ?? createCoachSpeech();
  let deps: DebriefVoiceDeps | null = opts.deps ?? null;
  let player: DebriefAudioPlayer | null = null;
  let subscription: { remove(): void } | undefined;
  let generation = 0;

  const release = (): void => {
    const p = player;
    const sub = subscription;
    player = null;
    subscription = undefined;
    if (sub) safe(() => sub.remove());
    if (p) {
      safe(() => p.pause());
      safe(() => p.remove());
    }
  };

  const stop = (): void => {
    generation++;
    release();
    safe(() => speech.stop());
  };

  return {
    stop,
    play(debrief, persona) {
      stop();
      const gen = generation;
      const speak = (): boolean => speech.say(debrief.text, persona);
      const uri = debrief.audioUri;
      if (!uri) return speak();
      try {
        deps = deps ?? defaultDeps();
        const d = deps;
        safe(() => d.setAudioMode({ ...CUE_AUDIO_MODE })); // plays in silent mode, ducks others
        const p = d.createPlayer(uri);
        player = p;
        // A clip that fails to load degrades to the device voice, once.
        subscription = p.addListener?.('playbackStatusUpdate', (status) => {
          const failed = typeof status === 'object' && status !== null && 'error' in status && Boolean((status as { error?: unknown }).error);
          if (failed && gen === generation) {
            release();
            speak();
          }
        });
        p.play();
        return true;
      } catch {
        release();
        return speak();
      }
    },
  };
}
