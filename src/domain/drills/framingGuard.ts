/**
 * Out-of-frame hysteresis shared by the drill engines. Pure TS, no timers: it only sees frame timestamps.
 * Enter the absence after visibility stays low for `enterMs`; leave after it stays good for `exitMs`.
 */
export interface FramingOptions {
  /** Visibility must stay below minVisibility this long before out_of_frame. Default 1000. */
  readonly outOfFrameEnterMs: number;
  /** Visibility must stay good this long before the drill resumes. Default 400. */
  readonly outOfFrameExitMs: number;
  /** Minimum gap between two out_of_frame cues. Default 12_000. */
  readonly outOfFrameCueIntervalMs: number;
}

export const DEFAULT_FRAMING_OPTIONS: FramingOptions = {
  outOfFrameEnterMs: 1000,
  outOfFrameExitMs: 400,
  outOfFrameCueIntervalMs: 12_000,
};

export type FramingAction =
  /** Frame is fine: run the normal drill logic. */
  | 'process'
  /** Grace window or recovery: ignore this frame so rep/touch logic is untouched. */
  | 'skip'
  /** Absence confirmed: engine switches to out_of_frame (check `queueOutOfFrameCue`). */
  | 'enter'
  /** Recovery confirmed: engine restores its phase (check `queueBackInFrameCue`). */
  | 'leave';

export interface FramingResult {
  readonly action: FramingAction;
  readonly queueOutOfFrameCue: boolean;
  readonly queueBackInFrameCue: boolean;
}

export interface FramingGuard {
  observe(ts: number, good: boolean, canEnter: boolean): FramingResult;
  reset(): void;
}

const R = (action: FramingAction, o = false, b = false): FramingResult => ({
  action,
  queueOutOfFrameCue: o,
  queueBackInFrameCue: b,
});

export function createFramingGuard(opts: FramingOptions): FramingGuard {
  let lowSince: number | null = null;
  let goodSince: number | null = null;
  let absent = false;
  let lastOofCue = -Infinity;
  let cueForAbsence = false;

  return {
    observe(ts, good, canEnter) {
      if (!absent) {
        if (good) {
          lowSince = null;
          return R('process');
        }
        if (!canEnter) {
          lowSince = null;
          return R('skip');
        }
        lowSince ??= ts;
        if (ts - lowSince < opts.outOfFrameEnterMs) return R('skip');
        absent = true;
        goodSince = null;
        cueForAbsence = ts - lastOofCue >= opts.outOfFrameCueIntervalMs;
        if (cueForAbsence) lastOofCue = ts;
        return R('enter', cueForAbsence);
      }
      if (!good) {
        goodSince = null;
        return R('skip');
      }
      goodSince ??= ts;
      if (ts - goodSince < opts.outOfFrameExitMs) return R('skip');
      absent = false;
      lowSince = null;
      goodSince = null;
      const back = cueForAbsence;
      cueForAbsence = false;
      return R('leave', false, back);
    },
    reset() {
      lowSince = null;
      goodSince = null;
      absent = false;
      lastOofCue = -Infinity;
      cueForAbsence = false;
    },
  };
}
