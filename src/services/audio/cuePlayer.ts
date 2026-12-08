import type { CoachPersona, CueId } from '../../types/contracts';

/** Metro asset id from require('.../assets/audio/cues/<file>.mp3'). Never a URL (ECON-1). */
export type CueAudioSource = number;
export type CueSourceMap = Readonly<Record<CoachPersona, Partial<Record<CueId, CueAudioSource>>>>;

export interface AudioPlayerLike {
  play(): void;
  pause(): void;
  seekTo(seconds: number): Promise<void> | void;
  volume: number;
  remove(): void;
}

export interface CuePlayerDeps {
  createPlayer(source: CueAudioSource): AudioPlayerLike;
  setAudioMode(mode: Record<string, unknown>): Promise<void>;
}

export interface CueSpeechFallback {
  say(text: string, persona: CoachPersona): boolean;
  stop(): void;
}

export interface CuePlayer {
  prepare(persona: CoachPersona): Promise<void>;
  play(id: CueId): boolean;
  stopAll(): void;
  reassertAudioMode(): Promise<void>;
  dispose(): void;
}

export type CuePriority = 'critical' | 'normal';

/** Cues that must be heard; everything else is droppable. */
export const CRITICAL_CUES: ReadonlySet<CueId> = new Set<CueId>([
  'ready_go',
  'drill_complete',
  'out_of_frame',
  'calibrate_step_back',
]);

export const CUE_TIMING = {
  /** Estimated spoken duration when the player gives no end event. */
  msPerChar: 65,
  minClipMs: 1200,
  /** A critical cue waits at most this long for the clip in flight. */
  criticalMaxWaitMs: 1500,
  /** Minimum gap between two normal cues. */
  normalGapMs: 2500,
  /** The same normal cue is not repeated within this window. */
  sameCueGapMs: 8000,
} as const;

export function cuePriority(id: CueId): CuePriority {
  return CRITICAL_CUES.has(id) ? 'critical' : 'normal';
}

export const CUE_AUDIO_MODE = {
  playsInSilentMode: true,
  shouldPlayInBackground: false,
  interruptionMode: 'duckOthers',
  interruptionModeAndroid: 'duckOthers',
} as const;

function defaultDeps(): CuePlayerDeps {
  return {
    createPlayer: (source) => {
      const { createAudioPlayer } = require('expo-audio') as typeof import('expo-audio');
      return createAudioPlayer(source) as unknown as AudioPlayerLike;
    },
    setAudioMode: (mode) => {
      const { setAudioModeAsync } = require('expo-audio') as typeof import('expo-audio');
      return setAudioModeAsync(mode as unknown as Parameters<typeof setAudioModeAsync>[0]);
    },
  };
}

function safe(fn: () => unknown): void {
  try {
    const r = fn();
    if (r && typeof (r as Promise<unknown>).catch === 'function')
      (r as Promise<unknown>).catch(() => undefined);
  } catch {
    /* FAIL-8: audio never throws into the drill path */
  }
}

export function createCuePlayer(opts: {
  sources: CueSourceMap;
  deps?: CuePlayerDeps;
  speech?: CueSpeechFallback;
  cueText?: (id: CueId) => string;
}): CuePlayer {
  const deps = opts.deps ?? defaultDeps();
  let players = new Map<CueId, AudioPlayerLike>();
  let persona: CoachPersona | null = null;
  let current: AudioPlayerLike | null = null;
  let generation = 0;
  let busyUntil = 0;
  let busyPriority: CuePriority | null = null;
  let lastNormalAt = -Infinity;
  const lastById = new Map<CueId, number>();
  let pending: ReturnType<typeof setTimeout> | null = null;

  const clearPending = (): void => {
    if (pending !== null) clearTimeout(pending);
    pending = null;
  };

  const markBusy = (id: CueId, priority: CuePriority): void => {
    let text = '';
    try {
      text = opts.cueText?.(id) ?? '';
    } catch {
      /* estimate only */
    }
    busyUntil = Date.now() + Math.max(CUE_TIMING.minClipMs, text.length * CUE_TIMING.msPerChar);
    busyPriority = priority;
  };

  const resetTiming = (): void => {
    clearPending();
    busyUntil = 0;
    busyPriority = null;
    lastNormalAt = -Infinity;
    lastById.clear();
  };

  const playNow = (id: CueId, priority: CuePriority): boolean => {
    clearPending();
    const activePersona = persona;
    if (activePersona === null) return false;
    const player = players.get(id);
    if (!player) {
      if (opts.speech && opts.cueText) {
        // The spoken cue replaces whatever clip was in flight (preemption already decided by play()).
        if (current) stopPlayer(current);
        current = null;
        try {
          const ok = opts.speech.say(opts.cueText(id), activePersona);
          if (ok) markBusy(id, priority);
          return ok;
        } catch {
          return false;
        }
      }
      return false;
    }
    try {
      safe(() => opts.speech?.stop());
      if (current && current !== player) stopPlayer(current);
      current = null;
      safe(() => player.seekTo(0)); // FAIL-8: an async seekTo rejection must not go unhandled
      player.play();
      current = player;
      markBusy(id, priority);
      return true;
    } catch {
      return false;
    }
  };

  const applyMode = async (): Promise<void> => {
    try {
      await deps.setAudioMode({ ...CUE_AUDIO_MODE });
    } catch {
      /* caption-only is acceptable */
    }
  };

  const stopPlayer = (p: AudioPlayerLike): void => {
    safe(() => p.pause());
    safe(() => p.seekTo(0));
  };

  const disposePlayers = (): void => {
    current = null;
    for (const p of players.values()) safe(() => p.remove());
    players = new Map();
  };

  const prewarm = async (p: AudioPlayerLike): Promise<void> => {
    try {
      p.volume = 0;
      p.play();
      p.pause();
      await p.seekTo(0);
    } catch {
      /* ignore: play() falls back to false if the player is broken */
    } finally {
      try {
        p.volume = 1;
      } catch {
        /* ignore */
      }
    }
  };

  return {
    async prepare(next) {
      const gen = ++generation;
      resetTiming();
      disposePlayers();
      persona = null;
      await applyMode();
      const map = opts.sources[next] ?? {};
      const created = new Map<CueId, AudioPlayerLike>();
      for (const [id, source] of Object.entries(map) as [CueId, CueAudioSource | undefined][]) {
        if (typeof source !== 'number') continue; // ECON-1: module ids only
        try {
          created.set(id, deps.createPlayer(source));
        } catch {
          /* skip broken cue */
        }
      }
      await Promise.all([...created.values()].map(prewarm));
      if (gen !== generation) {
        for (const p of created.values()) safe(() => p.remove()); // superseded or disposed
        return;
      }
      players = created;
      persona = next;
    },

    play(id) {
      if (persona === null) return false;
      const priority = cuePriority(id);
      const t = Date.now();
      const busy = t < busyUntil;
      if (priority === 'normal') {
        if (busy || pending !== null) return false; // never interrupt a sentence
        if (t - lastNormalAt < CUE_TIMING.normalGapMs) return false;
        const last = lastById.get(id);
        if (last !== undefined && t - last < CUE_TIMING.sameCueGapMs) return false;
        const ok = playNow(id, 'normal');
        if (ok) {
          lastNormalAt = t;
          lastById.set(id, t);
        }
        return ok;
      }
      if (!busy || busyPriority === 'normal') return playNow(id, 'critical');
      // Critical behind a critical clip: wait for it to end, but never longer than the cap.
      clearPending();
      const wait = Math.min(busyUntil - t, CUE_TIMING.criticalMaxWaitMs);
      pending = setTimeout(() => {
        pending = null;
        playNow(id, 'critical');
      }, wait);
      return true;
    },

    stopAll() {
      resetTiming();
      if (current) stopPlayer(current);
      current = null;
      safe(() => opts.speech?.stop());
    },

    reassertAudioMode: applyMode,

    dispose() {
      generation++;
      resetTiming();
      persona = null;
      disposePlayers();
      safe(() => opts.speech?.stop());
    },
  };
}
