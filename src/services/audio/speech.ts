import type { CoachPersona } from '../../types/contracts';

export interface SpeechDeps {
  speak(
    text: string,
    opts: {
      rate: number;
      pitch: number;
      language: string;
      onDone?: () => void;
      onStopped?: () => void;
      onError?: () => void;
    },
  ): void;
  stop(): void;
}

export const PERSONA_VOICE: Readonly<Record<CoachPersona, { rate: number; pitch: number }>> = {
  captain: { rate: 0.95, pitch: 0.95 },
  drill_sergeant: { rate: 1.08, pitch: 0.85 },
  hype: { rate: 1.12, pitch: 1.15 },
};

export interface CoachSpeech {
  say(text: string, persona: CoachPersona): boolean;
  stop(): void;
  readonly speaking: boolean;
}

const MAX_SPEECH_CHARS = 600;

function loadExpoSpeech(): SpeechDeps | null {
  try {
    const mod = require('expo-speech') as Partial<SpeechDeps> | null | undefined;
    if (!mod || typeof mod.speak !== 'function' || typeof mod.stop !== 'function') {
      return null;
    }
    const { speak, stop } = mod;
    return { speak, stop };
  } catch {
    return null;
  }
}

function defaultDeps(): SpeechDeps {
  return {
    speak: (text, opts) => {
      const mod = loadExpoSpeech();
      if (!mod) throw new Error('expo-speech unavailable');
      mod.speak(text, opts);
    },
    stop: () => {
      loadExpoSpeech()?.stop();
    },
  };
}

function truncateSpeechText(text: string, max = MAX_SPEECH_CHARS): string {
  if (text.length <= max) return text;
  const slice = text.slice(0, max);
  let lastEnd = -1;
  const re = /[.!?](?=\s|$)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(slice)) !== null) {
    lastEnd = match.index;
  }
  return lastEnd >= 0 ? slice.slice(0, lastEnd + 1) : slice;
}

export function createCoachSpeech(deps?: SpeechDeps): CoachSpeech {
  const resolvedDeps = deps ?? defaultDeps();
  let isSpeaking = false;
  let generation = 0;

  const stop = (): void => {
    generation++;
    isSpeaking = false;
    try {
      resolvedDeps.stop();
    } catch {
      /* speech never throws into the caller */
    }
  };

  return {
    say(text, persona) {
      const trimmed = text.trim();
      if (!trimmed) return false;
      const bounded = truncateSpeechText(trimmed);
      stop();
      const gen = ++generation;
      isSpeaking = true;
      const voice = PERSONA_VOICE[persona];
      try {
        resolvedDeps.speak(bounded, {
          rate: voice.rate,
          pitch: voice.pitch,
          language: 'en-US',
          onDone: () => {
            if (gen === generation) isSpeaking = false;
          },
          onStopped: () => {
            if (gen === generation) isSpeaking = false;
          },
          onError: () => {
            if (gen === generation) isSpeaking = false;
          },
        });
        return true;
      } catch {
        if (gen === generation) isSpeaking = false;
        return false;
      }
    },

    stop,

    get speaking() {
      return isSpeaking;
    },
  };
}
