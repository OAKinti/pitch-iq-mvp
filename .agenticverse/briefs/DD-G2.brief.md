# DD-G2 — Recorded pose clip source ("Film Mode" data path)

Repo: Expo SDK 58 / TypeScript 6 strict (`noUncheckedIndexedAccess`), Jest 30 via jest-expo. Read first: `src/types/contracts.ts` (PoseFrame, LANDMARK_COUNT=33, PRIVACY_REDACTED_LANDMARKS, sanitizePoseFrame — FROZEN, do not edit), `src/services/cv/poseFrame.ts` (RawPoseResult, toPoseFrame), `src/services/cv/poseSource.ts`, `src/services/cv/index.ts`, `src/state/useDrillRunner.ts`, and the existing tests under `src/__tests__/services/cv/` for style.

## Goal
Replay an offline-extracted MediaPipe clip (JSON produced by `scripts/extract-pose.py`) through the **existing** mediapipe PoseSourceProvider (`createMediapipePoseSource().ingest(raw)`), driven by video playback time. Film Mode must not need the native camera module.

## 1. New file `src/services/cv/recordedClip.ts`
```ts
import type { RawPoseResult } from './poseFrame';
export interface PoseClip {
  readonly name: string;
  readonly fps: number;
  readonly durationMs: number;
  readonly imageWidth: number;
  readonly imageHeight: number;
  /** Sorted by timestampMs ascending, strictly increasing, clip-relative (first ≥ 0). */
  readonly frames: ReadonlyArray<RawPoseResult>;
}
/** Validate unknown JSON (format below). Returns null if invalid: version !== 1, non-positive/non-finite fps/duration/size,
 *  zero frames, any frame with landmarks.length !== 33, non-finite numbers, or non-increasing timestamps. */
export function parsePoseClip(json: unknown): PoseClip | null;
export interface ClipCursor {
  /** Frames whose clip time is in (lastVideoTimeMs, videoTimeMs], each re-stamped with timestampMs = clipTs + loopOffsetMs
   *  so timestamps are strictly increasing across loops. If videoTimeMs < lastVideoTimeMs - 250 (video looped or seeked back),
   *  loopOffsetMs += durationMs + frameIntervalMs (1000/fps rounded) and frames from clip start up to videoTimeMs are returned.
   *  Never returns more than MAX_FRAMES_PER_STEP (= 90); if more are due, return only the LAST 90 (keeps the engine near real time). */
  next(videoTimeMs: number): RawPoseResult[];
  reset(): void;
}
export const MAX_FRAMES_PER_STEP = 90;
export function createClipCursor(clip: PoseClip): ClipCursor;
```
Each returned RawPoseResult carries `imageWidth/imageHeight` from the clip. Input JSON format:
`{ "version": 1, "name": string, "fps": number, "durationMs": number, "imageWidth": number, "imageHeight": number, "frames": [ { "timestampMs": number, "landmarks": [ {x,y,z,visibility}×33 ] } ] }`.
Pure TS: no React, no timers, no IO.

## 2. `src/services/cv/poseSource.ts` — `selectPoseSource` gains `film?: boolean`
Order: consent check first (unchanged) → if `opts.film` → return `{ ok: true, provider: createMediapipePoseSource(opts.clock) }` (film needs neither native camera nor `liveAllowed`, because it replays pre-recorded footage, not the camera) → existing simulate/live branches unchanged. `film` and `simulate` both true ⇒ film wins.

## 3. `src/state/useDrillRunner.ts` — `DrillRunnerOptions` gains `film?: boolean`, passed to `selectPoseSource` (only include the key when defined, like `seed`). No other behaviour change.

## 4. Barrel: export `recordedClip` from `src/services/cv/index.ts`.

## 5. Tests (must keep coverage thresholds: services ≥ the configured % in package.json; aim 100 % for recordedClip.ts)
- `src/__tests__/services/cv/recordedClip.test.ts`: parse valid / every invalid case listed; cursor: in-order stepping, exact boundary inclusion, nothing returned when time doesn't advance, loop re-stamp (timestamps strictly increase across a loop), seek-back detection threshold, MAX_FRAMES_PER_STEP cap keeps the last 90, reset().
- Integration: feed cursor output into `createMediapipePoseSource(fakeClock)` started session via `ingest` and assert frames delivered, face landmarks 1–10 redacted, and `stats().dropped === 0` across a loop.
- `selectPoseSource` film cases: consent missing → consent_missing; film with liveAllowed=false and nativeAvailable=false → ok mediapipe provider; film+simulate → mediapipe.
- Build test fixtures with a small helper (e.g. 10 frames at 30 fps), not a big JSON file.

## Verify (must all pass) 
`npx tsc --noEmit` and `npx jest src/__tests__/services/cv src/__tests__/state` and `npm run lint:tokens`.

## Don'ts
Do not edit `src/types/contracts.ts`, screens, components, or any existing test's assertions. No new dependencies.
