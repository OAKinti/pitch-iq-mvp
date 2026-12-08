import {
  CUE_AUDIO_MODE,
  createCuePlayer,
  type AudioPlayerLike,
  type CuePlayerDeps,
  type CueSourceMap,
} from '../../../services/audio/cuePlayer';
import { CUE_IDS, CUE_PERSONAS } from '../../../services/audio/cueClips';

const sources: CueSourceMap = {
  captain: { ready_go: 1, halfway: 2 },
  drill_sergeant: { ready_go: 3 },
  hype: {},
};

function mkPlayer(): AudioPlayerLike & { calls: string[] } {
  const calls: string[] = [];
  let vol = 1;
  return {
    calls,
    play: jest.fn(() => void calls.push(`play@${vol}`)),
    pause: jest.fn(() => void calls.push('pause')),
    seekTo: jest.fn(async (s: number) => void calls.push(`seek${s}`)),
    get volume() {
      return vol;
    },
    set volume(v: number) {
      vol = v;
    },
    remove: jest.fn(() => void calls.push('remove')),
  };
}

function setup() {
  const made: { source: number; p: ReturnType<typeof mkPlayer> }[] = [];
  const deps: CuePlayerDeps = {
    createPlayer: jest.fn((source: number) => {
      const p = mkPlayer();
      made.push({ source, p });
      return p;
    }),
    setAudioMode: jest.fn(() => Promise.resolve()),
  };
  return { made, deps, cp: createCuePlayer({ sources, deps }) };
}

describe('cuePlayer', () => {
  it('bundles every planned cue clip as a module id', () => {
    // jest.setup.js mocks cueSources for hermetic UI tests; this checks the real generated module (and that every
    // required mp3 exists, or the require throws).
    const { CUE_AUDIO_SOURCES } = jest.requireActual<typeof import('../../../services/audio/cueSources')>(
      '../../../services/audio/cueSources',
    );
    for (const persona of CUE_PERSONAS) {
      expect(Object.keys(CUE_AUDIO_SOURCES[persona]).sort()).toEqual([...CUE_IDS].sort());
      for (const id of CUE_IDS) expect(typeof CUE_AUDIO_SOURCES[persona][id]).toBe('number');
    }
  });

  it('only accepts module ids', async () => {
    const { deps } = setup();
    const bad = createCuePlayer({
      sources: {
        captain: { ready_go: 'https://x/y.mp3' as unknown as number },
        drill_sergeant: {},
        hype: {},
      },
      deps,
    });
    await bad.prepare('captain');
    expect(deps.createPlayer).not.toHaveBeenCalled();
    expect(bad.play('ready_go')).toBe(false);
  });

  it('returns false before prepare and for missing cue', async () => {
    const { cp } = setup();
    expect(cp.play('ready_go')).toBe(false);
    await cp.prepare('captain');
    expect(cp.play('turn_sharp')).toBe(false);
    expect(cp.play('ready_go')).toBe(true);
  });

  it('sets audio mode and pre-warms at volume 0 then restores 1', async () => {
    const { cp, made, deps } = setup();
    await cp.prepare('captain');
    expect(deps.setAudioMode).toHaveBeenCalledWith(CUE_AUDIO_MODE);
    expect(made).toHaveLength(2);
    for (const { p } of made) {
      expect(p.calls).toEqual(['play@0', 'pause', 'seek0']);
      expect(p.volume).toBe(1);
    }
  });

  it('second play stops the first; stopAll stops current', async () => {
    const { cp, made } = setup();
    await cp.prepare('captain');
    jest.useFakeTimers();
    cp.play('ready_go');
    jest.advanceTimersByTime(3000); // the first clip has finished; spacing rules allow the next cue
    cp.play('halfway');
    jest.useRealTimers();
    const a = made[0]!.p;
    const b = made[1]!.p;
    expect(a.calls.slice(-2)).toEqual(['pause', 'seek0']);
    expect(b.calls.at(-1)).toBe('play@1');
    cp.stopAll();
    expect(b.calls.slice(-2)).toEqual(['pause', 'seek0']);
    cp.stopAll();
  });

  it('never throws when a player throws', async () => {
    const { cp, made } = setup();
    await cp.prepare('captain');
    (made[0]!.p.play as jest.Mock).mockImplementation(() => {
      throw new Error('boom');
    });
    expect(cp.play('ready_go')).toBe(false);
    cp.play('halfway');
    (made[1]!.p.pause as jest.Mock).mockImplementation(() => {
      throw new Error('boom');
    });
    expect(() => cp.play('ready_go')).not.toThrow();
  });

  it('swallows an async seekTo rejection on play (FAIL-8)', async () => {
    const { cp, made } = setup();
    await cp.prepare('captain');
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);
    try {
      (made[0]!.p.seekTo as jest.Mock).mockImplementation(() =>
        Promise.reject(new Error('seek failed')),
      );
      expect(cp.play('ready_go')).toBe(true);
      await new Promise((r) => setImmediate(r));
      expect(unhandled).not.toHaveBeenCalled();
      expect(made[0]!.p.play).toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });

  it('survives throwing creation, prewarm, and audio mode', async () => {
    const p = mkPlayer();
    (p.play as jest.Mock).mockImplementation(() => {
      throw new Error('x');
    });
    const deps: CuePlayerDeps = {
      createPlayer: jest.fn((s: number) => {
        if (s === 1) throw new Error('create');
        return p;
      }),
      setAudioMode: jest.fn(() => Promise.reject(new Error('mode'))),
    };
    const cp = createCuePlayer({ sources, deps });
    await expect(cp.prepare('captain')).resolves.toBeUndefined();
    await expect(cp.reassertAudioMode()).resolves.toBeUndefined();
    expect(p.volume).toBe(1);
  });

  it('reassertAudioMode re-applies CUE_AUDIO_MODE', async () => {
    const { cp, deps } = setup();
    await cp.prepare('captain');
    await cp.reassertAudioMode();
    expect(deps.setAudioMode).toHaveBeenCalledTimes(2);
    expect(deps.setAudioMode).toHaveBeenLastCalledWith(CUE_AUDIO_MODE);
  });

  it('persona switch disposes old players', async () => {
    const { cp, made } = setup();
    await cp.prepare('captain');
    await cp.prepare('drill_sergeant');
    expect(made[0]!.p.remove).toHaveBeenCalled();
    expect(made[1]!.p.remove).toHaveBeenCalled();
    expect(cp.play('halfway')).toBe(false);
    expect(cp.play('ready_go')).toBe(true);
    cp.dispose();
    expect(made[2]!.p.remove).toHaveBeenCalled();
    expect(cp.play('ready_go')).toBe(false);
  });

  it('a superseded prepare discards its players', async () => {
    const { cp, made } = setup();
    const first = cp.prepare('captain');
    const second = cp.prepare('drill_sergeant');
    await Promise.all([first, second]);
    expect(made.slice(0, 2).every((m) => (m.p.remove as jest.Mock).mock.calls.length > 0)).toBe(
      true,
    );
    expect(cp.play('ready_go')).toBe(true);
  });

  it('default deps use expo-audio', async () => {
    const audio = jest.requireMock('expo-audio') as {
      createAudioPlayer: jest.Mock;
      setAudioModeAsync: jest.Mock;
    };
    const cp = createCuePlayer({ sources });
    await cp.prepare('captain');
    expect(audio.setAudioModeAsync).toHaveBeenCalled();
    expect(audio.createAudioPlayer).toHaveBeenCalledWith(1);
    expect(cp.play('ready_go')).toBe(true);
  });

  describe('priorities and spacing', () => {
    const textOf = (id: string) => `cue ${id} ${'x'.repeat(40)}`; // ~2.6 s estimated
    const mk = async (text: (id: string) => string = textOf) => {
      const made: ReturnType<typeof mkPlayer>[] = [];
      const deps: CuePlayerDeps = {
        createPlayer: () => {
          const p = mkPlayer();
          made.push(p);
          return p;
        },
        setAudioMode: () => Promise.resolve(),
      };
      const src: CueSourceMap = {
        captain: { ready_go: 1, out_of_frame: 2, halfway: 3, pace_up: 4, drill_complete: 5 },
        drill_sergeant: {},
        hype: {},
      };
      const cp = createCuePlayer({ sources: src, deps, cueText: text });
      await cp.prepare('captain');
      made.forEach((p) => (p.play as jest.Mock).mockClear());
      return { cp, made };
    };
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('drops a normal cue that arrives mid-sentence', async () => {
      const { cp, made } = await mk();
      expect(cp.play('halfway')).toBe(true);
      jest.advanceTimersByTime(500);
      expect(cp.play('pace_up')).toBe(false);
      expect(made[3]!.play).not.toHaveBeenCalled();
    });

    it('enforces 2.5 s between normal cues and 8 s for the same cue', async () => {
      const { cp } = await mk();
      expect(cp.play('halfway')).toBe(true);
      jest.advanceTimersByTime(2400); // clip over (est. ~2.6 s? no: still busy) -> dropped either way
      expect(cp.play('pace_up')).toBe(false);
      jest.advanceTimersByTime(1000);
      expect(cp.play('pace_up')).toBe(true);
      jest.advanceTimersByTime(3000);
      expect(cp.play('halfway')).toBe(false); // same cue < 8 s after its last play
      jest.advanceTimersByTime(6000);
      expect(cp.play('halfway')).toBe(true);
    });

    it('gap rules hold on their own when the previous clip has already finished', async () => {
      // Short lines: each clip is "busy" for only minClipMs (1.2 s), so these drops are the
      // normalGapMs / sameCueGapMs rules, not the busy check.
      const { cp } = await mk(() => 'ok');
      expect(cp.play('halfway')).toBe(true); // t = 0
      jest.advanceTimersByTime(1500); // not busy, but < 2.5 s since the last normal cue
      expect(cp.play('pace_up')).toBe(false);
      jest.advanceTimersByTime(1000); // t = 2500
      expect(cp.play('pace_up')).toBe(true);
      jest.advanceTimersByTime(2500); // t = 5000: 2.5 s since pace_up, only 5 s since halfway
      expect(cp.play('halfway')).toBe(false);
      jest.advanceTimersByTime(3000); // t = 8000
      expect(cp.play('halfway')).toBe(true);
    });

    it('a critical cue preempts a normal cue immediately', async () => {
      const { cp, made } = await mk();
      cp.play('halfway');
      expect(cp.play('out_of_frame')).toBe(true);
      expect(made[2]!.pause).toHaveBeenCalled();
      expect(made[1]!.play).toHaveBeenCalledTimes(1);
    });

    it('a critical cue waits for a critical clip, capped at 1.5 s', async () => {
      const { cp, made } = await mk();
      cp.play('ready_go');
      expect(cp.play('out_of_frame')).toBe(true); // queued
      expect(made[1]!.play).not.toHaveBeenCalled();
      jest.advanceTimersByTime(1499);
      expect(made[1]!.play).not.toHaveBeenCalled();
      jest.advanceTimersByTime(2);
      expect(made[1]!.play).toHaveBeenCalledTimes(1);
    });

    it('a newer waiting critical cue replaces the older one; normal cues are dropped while waiting', async () => {
      const { cp, made } = await mk();
      cp.play('ready_go');
      cp.play('out_of_frame');
      cp.play('drill_complete');
      expect(cp.play('halfway')).toBe(false);
      jest.advanceTimersByTime(1600);
      expect(made[1]!.play).not.toHaveBeenCalled();
      expect(made[4]!.play).toHaveBeenCalledTimes(1);
    });

    it('stopAll cancels a waiting critical cue and clears the spacing state', async () => {
      const { cp, made } = await mk();
      cp.play('ready_go');
      cp.play('out_of_frame');
      cp.stopAll();
      jest.advanceTimersByTime(2000);
      expect(made[1]!.play).not.toHaveBeenCalled();
      expect(cp.play('halfway')).toBe(true);
    });

    it('speech-fallback cues also occupy the channel; a throwing cueText still estimates', async () => {
      const deps: CuePlayerDeps = { createPlayer: () => mkPlayer(), setAudioMode: () => Promise.resolve() };
      const speech = { say: jest.fn(() => true), stop: jest.fn() };
      let boom = false;
      const cp = createCuePlayer({
        sources: { captain: {}, drill_sergeant: {}, hype: {} },
        deps,
        speech,
        cueText: () => {
          if (boom) throw new Error('x');
          return 'short';
        },
      });
      await cp.prepare('captain');
      expect(cp.play('halfway')).toBe(true);
      expect(cp.play('pace_up')).toBe(false);
      jest.advanceTimersByTime(3000);
      boom = true;
      expect(cp.play('pace_up')).toBe(false); // say() path: cueText throws -> not played
    });
  });
});
