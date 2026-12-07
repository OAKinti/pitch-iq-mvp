import { createCoachSpeech, PERSONA_VOICE, type SpeechDeps } from '../../../services/audio/speech';
import type { CoachPersona } from '../../../types/contracts';

type SpeakOpts = Parameters<SpeechDeps['speak']>[1];

function makeDeps() {
  const speak = jest.fn((_text: string, _opts: SpeakOpts) => undefined);
  const stop = jest.fn(() => undefined);
  return { deps: { speak, stop } satisfies SpeechDeps, speak, stop };
}

describe('createCoachSpeech', () => {
  it('maps each CoachPersona to exact rate, pitch, and en-US language', () => {
    expect(Object.keys(PERSONA_VOICE).sort()).toEqual(['captain', 'drill_sergeant', 'hype']);
    const cases: [CoachPersona, number, number][] = [
      ['captain', 0.95, 0.95],
      ['drill_sergeant', 1.08, 0.85],
      ['hype', 1.12, 1.15],
    ];
    for (const [persona, rate, pitch] of cases) {
      const { deps, speak } = makeDeps();
      const speech = createCoachSpeech(deps);
      expect(speech.say('  Keep your touches crisp.  ', persona)).toBe(true);
      const call = speak.mock.calls[0];
      if (!call) throw new Error('expected speak call');
      expect(call[0]).toBe('Keep your touches crisp.');
      expect(call[1]).toMatchObject({ rate, pitch, language: 'en-US' });
    }
  });

  it('returns false without speaking on empty or whitespace-only text', () => {
    const { deps, speak, stop } = makeDeps();
    const speech = createCoachSpeech(deps);
    expect(speech.say('', 'captain')).toBe(false);
    expect(speech.say('   \n\t  ', 'hype')).toBe(false);
    expect(speak).not.toHaveBeenCalled();
    expect(stop).not.toHaveBeenCalled();
    expect(speech.speaking).toBe(false);
  });

  it('uses latest-wins semantics (calls stop before speak and ignores stale callbacks)', () => {
    const order: string[] = [];
    const captured: SpeakOpts[] = [];
    const deps: SpeechDeps = {
      stop: () => {
        order.push('stop');
      },
      speak: (text, opts) => {
        order.push(`speak:${text}`);
        captured.push(opts);
      },
    };
    const speech = createCoachSpeech(deps);

    expect(speech.say('First cue', 'captain')).toBe(true);
    expect(speech.say('Second cue', 'hype')).toBe(true);
    expect(order).toEqual(['stop', 'speak:First cue', 'stop', 'speak:Second cue']);
    expect(speech.speaking).toBe(true);

    // Stale callback from the superseded utterance must not clear current speaking state.
    captured[0]?.onStopped?.();
    expect(speech.speaking).toBe(true);

    captured[1]?.onDone?.();
    expect(speech.speaking).toBe(false);
  });

  it('truncates long text at the last sentence end <= 600 chars, or hard-cuts at 600', () => {
    const { deps, speak } = makeDeps();
    const speech = createCoachSpeech(deps);

    const intro = 'You averaged 94.5 OVR today. Hold your rhythm!';
    const filler = ' keep pushing forward every single rep'.repeat(20);
    expect(`${intro}${filler}`.length).toBeGreaterThan(600);

    expect(speech.say(`${intro}${filler}`, 'captain')).toBe(true);
    const first = speak.mock.calls[0]?.[0];
    expect(first).toBe(intro);
    expect((first ?? '').length).toBeLessThanOrEqual(600);

    const noSentence = 'a'.repeat(750);
    expect(speech.say(noSentence, 'drill_sergeant')).toBe(true);
    const second = speak.mock.calls[1]?.[0];
    expect(second).toBe('a'.repeat(600));
  });

  it('tracks speaking flag across onDone, onStopped, onError, and stop()', () => {
    const { deps, speak, stop } = makeDeps();
    const speech = createCoachSpeech(deps);

    expect(speech.speaking).toBe(false);

    speech.say('One', 'captain');
    expect(speech.speaking).toBe(true);
    speak.mock.calls[0]?.[1].onDone?.();
    expect(speech.speaking).toBe(false);

    speech.say('Two', 'captain');
    expect(speech.speaking).toBe(true);
    speak.mock.calls[1]?.[1].onStopped?.();
    expect(speech.speaking).toBe(false);

    speech.say('Three', 'captain');
    expect(speech.speaking).toBe(true);
    speak.mock.calls[2]?.[1].onError?.();
    expect(speech.speaking).toBe(false);

    speech.say('Four', 'captain');
    expect(speech.speaking).toBe(true);
    speech.stop();
    expect(stop).toHaveBeenCalled();
    expect(speech.speaking).toBe(false);
  });

  it('never throws when deps.speak or deps.stop throw', () => {
    const deps: SpeechDeps = {
      speak: () => {
        throw new Error('tts failed');
      },
      stop: () => {
        throw new Error('stop failed');
      },
    };
    const speech = createCoachSpeech(deps);
    expect(() => speech.stop()).not.toThrow();
    expect(speech.say('Go!', 'hype')).toBe(false);
    expect(speech.speaking).toBe(false);
  });

  it('uses expo-speech default deps when omitted', () => {
    const expoSpeech = require('expo-speech') as { speak: jest.Mock; stop: jest.Mock };
    expoSpeech.speak.mockClear();
    expoSpeech.stop.mockClear();

    const speech = createCoachSpeech();
    expect(speech.say('Ready, go!', 'drill_sergeant')).toBe(true);
    expect(expoSpeech.stop).toHaveBeenCalledTimes(1);
    expect(expoSpeech.speak).toHaveBeenCalledWith(
      'Ready, go!',
      expect.objectContaining({ rate: 1.08, pitch: 0.85, language: 'en-US' }),
    );
    speech.stop();
    expect(expoSpeech.stop).toHaveBeenCalledTimes(2);
  });

  it('returns false when expo-speech module is missing or incomplete', () => {
    jest.resetModules();
    jest.doMock('expo-speech', () => {
      throw new Error('missing expo-speech');
    });
    const missing = (
      require('../../../services/audio/speech') as typeof import('../../../services/audio/speech')
    ).createCoachSpeech();
    expect(missing.say('Halfway!', 'captain')).toBe(false);
    expect(missing.speaking).toBe(false);
    expect(() => missing.stop()).not.toThrow();

    jest.resetModules();
    jest.doMock('expo-speech', () => ({}));
    const incomplete = (
      require('../../../services/audio/speech') as typeof import('../../../services/audio/speech')
    ).createCoachSpeech();
    expect(incomplete.say('Halfway!', 'hype')).toBe(false);
    expect(incomplete.speaking).toBe(false);
    jest.dontMock('expo-speech');
    jest.resetModules();
  });
});
