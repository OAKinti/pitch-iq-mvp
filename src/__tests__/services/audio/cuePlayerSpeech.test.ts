import { createCuePlayer, type CuePlayerDeps, type CueSourceMap } from '../../../services/audio';
import type { CueId } from '../../../types/contracts';

function makeDeps() {
  const players: Array<{ play: jest.Mock; pause: jest.Mock; seekTo: jest.Mock; remove: jest.Mock; volume: number }> = [];
  const deps: CuePlayerDeps = {
    createPlayer: () => {
      const p = {
        play: jest.fn(),
        pause: jest.fn(),
        seekTo: jest.fn(),
        remove: jest.fn(),
        volume: 1,
      };
      players.push(p);
      return p;
    },
    setAudioMode: jest.fn(() => Promise.resolve()),
  };
  return { deps, players };
}

describe('createCuePlayer speech fallback', () => {
  const cueText = (id: CueId) => `Cue: ${id}`;

  it('prefers cached audio clip over speech fallback when clip exists', async () => {
    const { deps, players } = makeDeps();
    const sources: CueSourceMap = {
      captain: { ready_go: 42 },
      drill_sergeant: {},
      hype: {},
    };
    const speech = { say: jest.fn(() => true), stop: jest.fn() };
    const player = createCuePlayer({ sources, deps, speech, cueText });

    await player.prepare('captain');
    players[0]?.play.mockClear();

    expect(player.play('ready_go')).toBe(true);
    expect(players[0]?.play).toHaveBeenCalledTimes(1);
    expect(speech.say).not.toHaveBeenCalled();
  });

  it('never overlaps channels: a clip silences speech and spoken cues stop the active clip', async () => {
    const { deps, players } = makeDeps();
    const sources: CueSourceMap = { captain: { ready_go: 42 }, drill_sergeant: {}, hype: {} };
    const speech = { say: jest.fn(() => true), stop: jest.fn() };
    const player = createCuePlayer({ sources, deps, speech, cueText });
    await player.prepare('captain');
    const clip = players[0]!;
    clip.pause.mockClear();

    expect(player.play('ready_go')).toBe(true); // clip starts -> speech stopped first
    expect(speech.stop).toHaveBeenCalledTimes(1);

    // 'halfway' is a normal cue: it would be dropped mid-clip, so use a critical one to prove the channels never overlap
    jest.useFakeTimers();
    expect(player.play('out_of_frame')).toBe(true); // critical: waits for the clip (max 1.5 s) then speaks
    expect(speech.say).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1500);
    jest.useRealTimers();
    expect(clip.pause).toHaveBeenCalledTimes(1);
    expect(speech.say).toHaveBeenCalledWith('Cue: out_of_frame', 'captain');
  });

  it('uses speech fallback when no cached clip exists and returns its result', async () => {
    const { deps } = makeDeps();
    const sources: CueSourceMap = { captain: {}, drill_sergeant: {}, hype: {} };
    const speech = { say: jest.fn(() => true), stop: jest.fn() };
    const player = createCuePlayer({ sources, deps, speech, cueText });

    await player.prepare('hype');
    expect(player.play('halfway')).toBe(true);
    expect(speech.say).toHaveBeenCalledWith('Cue: halfway', 'hype');

    speech.say.mockReturnValueOnce(false);
    expect(player.play('final_push')).toBe(false);
  });

  it('returns false when speech is passed without cueText', async () => {
    const { deps } = makeDeps();
    const sources: CueSourceMap = { captain: {}, drill_sergeant: {}, hype: {} };
    const speech = { say: jest.fn(() => true), stop: jest.fn() };
    const player = createCuePlayer({ sources, deps, speech });

    await player.prepare('captain');
    expect(player.play('halfway')).toBe(false);
    expect(speech.say).not.toHaveBeenCalled();
  });

  it('does not use speech fallback before prepare or after dispose', async () => {
    const { deps } = makeDeps();
    const sources: CueSourceMap = { captain: {}, drill_sergeant: {}, hype: {} };
    const speech = { say: jest.fn(() => true), stop: jest.fn() };
    const player = createCuePlayer({ sources, deps, speech, cueText });

    expect(player.play('ready_go')).toBe(false);
    expect(speech.say).not.toHaveBeenCalled();

    await player.prepare('drill_sergeant');
    player.dispose();
    expect(speech.stop).toHaveBeenCalledTimes(1);

    expect(player.play('ready_go')).toBe(false);
    expect(speech.say).not.toHaveBeenCalled();
  });

  it('stops speech on stopAll()', async () => {
    const { deps } = makeDeps();
    const sources: CueSourceMap = { captain: {}, drill_sergeant: {}, hype: {} };
    const speech = { say: jest.fn(() => true), stop: jest.fn() };
    const player = createCuePlayer({ sources, deps, speech, cueText });

    await player.prepare('captain');
    player.stopAll();
    expect(speech.stop).toHaveBeenCalledTimes(1);
  });

  it('returns false without throwing if speech.say throws', async () => {
    const { deps } = makeDeps();
    const sources: CueSourceMap = { captain: {}, drill_sergeant: {}, hype: {} };
    const speech = {
      say: jest.fn(() => {
        throw new Error('speech error');
      }),
      stop: jest.fn(),
    };
    const player = createCuePlayer({ sources, deps, speech, cueText });

    await player.prepare('captain');
    expect(player.play('ready_go')).toBe(false);
  });
});
