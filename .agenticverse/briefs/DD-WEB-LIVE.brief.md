# DD-WEB-LIVE — live camera drill in the browser (public-link MVP)

Owner decision (Dec 8, ~1:30 AM; demo Tue Dec 8 4:30 PM, code freeze 12 PM): turn the demo into a usable MVP.
Judges scan a QR code, open a public URL on their own phone (iPhone Safari / Android Chrome), do a 30 s Ball Mastery
drill in front of the camera, and get a real OVR card + spoken coach debrief. No install, no laptop.

## Where you work
- Worktree `D:\company ideas\pitch-iq-mvp\.claude\worktrees\web-live`, branch `claude/dd-web-live` (from trunk
  `claude/demo-day` @ d8ddcc8). Commit there. Never push to main, never force-push. Do not deploy anything.
- Read first: `AGENTS.md` / `CLAUDE.md` if present, `docs/INTERFACE_CONTRACTS.md`, `scripts/check-compliance.mjs`,
  `src/services/cv/{poseSource.ts,poseFrame.ts,mediapipeBinding.ts,MediapipePoseView.tsx,recordedClip.ts}`,
  `src/screens/CombineDrillScreen.tsx`, `src/state/useDrillRunner.ts`, `src/components/SkeletonOverlay*`.

## Goal
A third live path: **web live camera** using `@mediapipe/tasks-vision` (PoseLandmarker, VIDEO running mode) feeding
the EXISTING pipeline: `RawPoseResult` → `toPoseFrame` → `PoseSourceProvider` → drill engine → Skia/overlay skeleton →
OVR → debrief. Native (Expo Go / dev build) behaviour must not change.

## Requirements
1. Web-only code: platform files (`*.web.ts(x)`) or `Platform.OS === 'web'` + lazy `import()`, so the native bundle never
   includes tasks-vision and Expo Go never crashes (FAIL-1). Keep the "one file references the pose library" rule
   (SEC-3) in spirit: one web binding file (e.g. `src/services/cv/webPoseBinding.web.ts`) is the only file importing
   `@mediapipe/tasks-vision`; update the compliance script/contract docs if they enumerate allowed files.
2. Camera: `getUserMedia` with `playsinline` + `muted` video (iOS Safari requirement), started from a user tap (Start
   button); facing toggle (front default, rear option); clear error states mapped to the existing reasons
   (`native_unavailable` → "This browser can't open the camera", permission denied → existing copy). Stop all tracks
   on unmount/finish/background.
3. Model: `pose_landmarker_lite.task` + wasm, pinned versions. Loading from the official CDNs at runtime is fine
   (jsdelivr for `@mediapipe/tasks-vision@<pinned>/wasm`, storage.googleapis.com for the model): do NOT commit the
   model or wasm binaries. GPU delegate with CPU fallback. Show a "Loading coach vision…" state.
4. Privacy/compliance unchanged: frames never leave the device, nothing is recorded or uploaded; face landmarks 1–10
   redacted exactly as the native path does (reuse the existing mapping); consent gate (`camera_skeletal_tracking`)
   and the under-13 parent lock (`liveAllowed`) apply exactly as for native live mode.
5. `selectPoseSource` / the Combine screen: on web, `nativeAvailable` = camera + tasks-vision available. Simulate and
   Film modes keep working on web. Mirror the preview for the front camera; landmarks must line up with the overlay.
6. Performance: process at most ~20 fps (skip frames by `requestVideoFrameCallback`/rAF timestamps), downscale input if
   needed; show the existing fps meter. Must stay responsive on an iPhone 12-class phone.
7. Web build: `npx expo export --platform web` must succeed. Set `app.json` `expo.web.output` to `"single"` (SPA) if
   needed for hosting; don't change native config. Check that the app's Supabase + voice paths work on web (CORS for
   the edge functions; expo-audio/expo-speech web behaviour for cues and the debrief audio). Fix small web-only
   breakages you find on the demo path (onboarding → Combine live → OVR → debrief audio → squad); list anything you
   could not fix.
8. Tests: jest unit tests for the web binding with tasks-vision mocked (landmark mapping incl. face redaction, frame
   throttling, start/stop lifecycle, error mapping). Never edit existing tests just to get green.
   `npm run verify` must exit 0.

## Out of scope
Native dev builds, accounts/login, shuttle live tracking, hardware files, deploying.

## Report back (final message)
Files changed, test counts, `expo export -p web` result, how you checked it in a browser (run `npx expo start --web`
and load it with Playwright or similar if available; desktop Chrome with a fake camera flag
`--use-fake-device-for-media-stream` is acceptable), known risks, and the commit hash on `claude/dd-web-live`.
