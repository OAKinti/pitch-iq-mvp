# DD-G4 — Share screen: one working "Share my card" via React Native Share

Repo: Expo SDK 58 RN 0.88, TS strict. Read: `src/screens/HighlightShareScreen.tsx`, `src/components/index.ts` (HudButton, HudPanel, OvrSticker, ScreenFrame, SectionLabel, NavBackButton), `src/theme/tokens.ts` (ONLY source of colors/sizes — `npm run lint:tokens` rejects hex/rgba/magic numbers in screens), `src/state/AppStateContext.tsx` (useAppState: results, ovr, badges, ageBracket, profile/persona/position if present), existing tests for this screen under `src/__tests__/` (find with the testIDs), `.maestro/` flows referencing share testIDs.

## Change `src/screens/HighlightShareScreen.tsx` (demo-facing)
- REMOVE from the UI: the printed ffmpeg command, the SPEC_CHIPS row, the three Instagram/TikTok target buttons and their "Prepared · … / Native handoff ships Day 6" text. Remove now-unused imports (buildHighlightClipArgs, toFfmpegCommand, INSTAGRAM_EXPORT_SPEC, STICKER_SPEC, getShareConfig, ShareTarget) from THIS file only — do not delete the services.
- KEEP: the OvrSticker preview (the card), the peak-streak window summary line (e.g. "Peak streak 12.0 s – 27.0 s"), the under-13/unknown-age lock (`locked` → existing locked notice, testID `share-age-locked` must remain if it exists) .
- ADD: primary `HudButton` testID `share-card` label "Share my card" → `Share.share({ message })` from 'react-native' where message = `My PitchIQ OVR is ${ovr} (${band/position if available}). Badges: ${top 2 badge names}. Think you can beat it? Join my squad on PitchIQ.` (build via a small exported pure function `buildShareMessage(input)` in the same file). Await it inside try/catch; on `action === Share.sharedAction` show a short confirmation Text (testID `share-done`, "Shared"). Disabled when locked or no result.
- Never include age, consent, or any personal data besides OVR/badges/position in the message.

## Tests
Update/replace this screen's tests: renders card, button calls `Share.share` (jest.spyOn(Share,'share').mockResolvedValue({action: Share.sharedAction})) with the message, shows `share-done`, locked state disables sharing, `buildShareMessage` unit cases. RNTL v14: render/fireEvent/act are async — always await; wrap in SafeAreaProvider with initialWindowMetrics like existing screen tests. Update any Maestro flow that taps removed testIDs to tap `share-card` instead.

## Verify
`npx tsc --noEmit` ; `npx jest --coverage=false <this screen's tests>` ; `npm run lint:tokens`.

## Don'ts
No new deps; don't delete service files; don't touch other screens/contracts.

## Context files (read all of these)
- src/screens/HighlightShareScreen.tsx
- src/types/contracts.ts
- src/state/AppStateContext.tsx
- src/components/index.ts
- src/theme/tokens.ts
- src/__tests__/ui/highlightShare.test.tsx
- src/__tests__/ui/helpers.tsx
- src/__tests__/ui/maestroFlows.test.ts
- .maestro/sticker-share.yaml
- .maestro/under13-share-locked.yaml
