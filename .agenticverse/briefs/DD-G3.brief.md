# DD-G3 — On-device coach speech (expo-speech) as the zero-key voice fallback

Repo: Expo SDK 58, TS 6 strict + noUncheckedIndexedAccess, Jest 30 (jest-expo). `expo-speech` is already installed (package.json). Read first: `src/services/audio/cuePlayer.ts`, `src/services/audio/index.ts`, `src/services/audio/cueClips.ts`, `src/services/voice/personas.ts`, `src/types/contracts.ts` (CoachPersona, CueId — FROZEN), `jest.setup.js`, tests in `src/__tests__/services/audio/`.

## 1. New `src/services/audio/speech.ts`
```ts
export interface SpeechDeps { speak(text: string, opts: { rate: number; pitch: number; language: string; onDone?: () => void; onStopped?: () => void; onError?: () => void }): void; stop(): void; }
export const PERSONA_VOICE: Readonly<Record<CoachPersona, { rate: number; pitch: number }>>; // captain {0.95,0.95}, drill_sergeant {1.08,0.85}, hype {1.12,1.15} — keys must match CoachPersona values exactly
export interface CoachSpeech { say(text: string, persona: CoachPersona): boolean; stop(): void; readonly speaking: boolean; }
export function createCoachSpeech(deps?: SpeechDeps): CoachSpeech;
```
- Default deps lazily `require('expo-speech')` inside try/catch (like cuePlayer's defaultDeps); if unavailable, `say` returns false.
- `say`: latest-wins — calls `stop()` first, then `speak(text, {...PERSONA_VOICE[persona], language: 'en-US'})`; trims text, returns false for empty text; never throws (catch → false). `speaking` true until onDone/onStopped/onError.
- Max 600 characters (truncate at the last sentence end ≤ 600, else hard cut).

## 2. `src/services/audio/cuePlayer.ts` — speech fallback for cues
- `createCuePlayer(opts: { sources; deps?; speech?: { say(text: string, persona: CoachPersona): boolean; stop(): void }; cueText?: (id: CueId) => string })`.
- In `play(id)`: if a cached clip exists → unchanged behaviour. If no clip AND `opts.speech` AND `opts.cueText` AND a persona is prepared → `opts.speech.say(opts.cueText(id), persona)` and return its result. `stopAll()` / `dispose()` also call `opts.speech?.stop()`.
- Existing behaviour and tests must be unchanged when `speech` is not passed.

## 3. Export from `src/services/audio/index.ts`. Add an `expo-speech` mock to `jest.setup.js` (`jest.mock('expo-speech', () => ({ speak: jest.fn(), stop: jest.fn() }))`) only if none exists.

## 4. Tests: `src/__tests__/services/audio/speech.test.ts` (persona params, latest-wins, empty text, truncation at sentence end, throw-safety, speaking flag lifecycle, missing module → false) and new cases in the cuePlayer test file for the fallback path (clip wins over speech; speech used when no clip; not used before prepare; stopAll stops speech). Coverage for these files 100 % lines.

## Verify
`npx tsc --noEmit` ; `npx jest src/__tests__/services/audio --coverage=false` ; `npm run lint:tokens`.

## Don'ts
No edits to contracts, screens, AppStateContext, or existing assertions. No new deps.
