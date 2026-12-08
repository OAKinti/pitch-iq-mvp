# DD-POLISH — demo-day product polish (Tue Dec 8 2026; builders report by 10:15 AM, code freeze 12 PM, demo 4:30 PM)

The owner ran the deployed web app (https://pitch-iq-mvp.expo.app, laptop + iPhone Safari) and said:
"it looks more like a wireframe than an actual product". Their feedback:

- The frames page should be a dynamic 3D model you can spin, like a premium eyewear companion app.
- On video the skeleton doesn't sync with the body.
- The front end isn't built out and isn't laptop friendly.
- After typing the birth year, focus doesn't move to the month.
- The landing and training don't invest you.
- The coach sounds robotic, and its interruptions aren't natural.
- The out-of-frame warnings are too frequent.
- There's no drill demo or walkthrough, so the user is "working blind".
- They want a glasses-POV demo of a drill.

The biggest issue is UI/UX.

## Style guide (owner-supplied; already the palette in `src/theme/tokens.ts`; do not change these values)
| Name | Hex | Role |
|---|---|---|
| Obsidian 950 | #07090B | app background |
| Carbon 850 | #10151A | card backgrounds |
| Frost 100 | #E8EEF2 | main text |
| Lime 500 | #C6FF00 | brand colour |
| Cyan 400 | #38E1FF | live data |

The target feel is a premium sports-tech product: depth and elevation, generous spacing, confident type hierarchy, purposeful motion, and real content. Placeholder boxes are not acceptable.

## Rules for every slice
- Work ONLY in your worktree and branch (below). Touch ONLY the files your slice owns. New files are fine inside your
  slice's area. If you truly need a change in another slice's file, write it in your report instead.
- `node_modules` is a junction to the main repo. Do not run `npm install` (three + @types/three are already installed).
  Adding a dependency needs the orchestrator, so say so in your report.
- Raw colours and sizes go only in `src/theme/tokens.ts`. Additive tokens are allowed only in the UX slice; other slices
  use existing tokens or a local `StyleSheet` that references tokens. `npm run lint:tokens` must pass.
- Every interactive element gets a `testID`.
- RNTL 14: `render`/`fireEvent`/`act` are async, so always `await` them. Wrap UI in `SafeAreaProvider initialMetrics`.
- Never edit or delete an existing test assertion to get green. Behaviour changes need new or updated tests that state the
  new behaviour; say which in your report.
- The web build must keep working. Expo Go on the iPhone is the native fallback: web-only features need a `.web.tsx`
  plus a graceful native file.
- Copy rules:
  - Never call the frames "protective", "header-proof" or "impact-rated".
  - Frames copy that makes any claim says "Unvalidated display prototype — not eye protection".
  - No brand names of real products or companies in UI or code comments.
  - Glasses features that don't exist yet are labelled "Concept preview".
- Never commit binaries (png/jpg/glb/stl/mp3/mp4). Never read `.env*` or `supabase/.env.secrets`.
- Check yourself before committing:
  - `npm run typecheck`
  - `npm run lint:tokens`
  - `npx jest <your test paths>`
  - then ONE full `npm run verify` at the end
- Then `git add` your files, and commit on your branch with a message ending
  `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Do NOT push and do NOT merge.
- Report (under 250 words):
  - files changed;
  - what the user will now see;
  - test counts and verify result;
  - anything left undone or risky.

---

## Slice `cue` — natural coach (worktree `.claude/worktrees/cue`, branch `claude/dd-cue`)
Owns:
- `src/domain/drills/ballMastery.ts` and `src/domain/drills/agilityShuttle.ts` (+ their tests); `src/domain/` is pure TS with 100% coverage;
- `src/services/audio/cuePlayer.ts` (+ test);
- `src/services/voice/cueLibrary.ts` (+ test);
- `scripts/generate-cue-audio.ts` (voice settings only; do NOT run it, because it calls a paid API).

1. **Out-of-frame hysteresis.** Today a single frame under `minVisibility` enters `out_of_frame` and queues a cue
   (`ballMastery.ts` ~line 213; same in agilityShuttle).
   - Enter `out_of_frame` only after visibility stays low for ≥ 1000 ms. Leave only after it stays good for ≥ 400 ms.
   - Queue `out_of_frame` at most once per 12 s.
   - Queue `back_in_frame` only if an `out_of_frame` cue was actually queued for that absence.
   - Put the thresholds in the drill config with defaults.
   - Make sure the rep/touch logic is not corrupted during the grace window.
2. **No mid-sentence interruptions** (`cuePlayer.ts`: currently "latest wins" stops the playing clip). Add priorities:
   - **critical:** `ready_go`, `drill_complete`, `out_of_frame`, `calibrate_step_back`;
   - **normal:** everything else.
   - A normal cue that arrives while another clip or utterance is still playing is dropped. Use an estimated duration
     (text length × ~65 ms/char, min 1.2 s) if the player gives no end event.
   - A critical cue waits for the current clip to end (max 1.5 s), or preempts only a normal cue.
   - Minimum 2.5 s gap between normal cues, and the same normal cue at most once per 8 s.
   - Keep FAIL-8 (audio never throws). Keep the `CuePlayer` interface backwards compatible.
3. **Human coach lines.** Rewrite `CUE_TEXT` for all 3 personas (captain = calm mentor, drill_sergeant = tough but fair,
   hype = big-brother energy):
   - short (≤ 9 words), conversational, contractions, specific to football, encouraging, and varied;
   - `out_of_frame` gentle ("Lost you for a sec — step back in");
   - no exclamation spam.
   - Keep the CueId set unchanged (`src/types/contracts.ts` is frozen).
   - In `generate-cue-audio.ts`, set ElevenLabs voice_settings for a natural read (stability ~0.35–0.45,
     similarity ~0.75, style ~0.3, use_speaker_boost true) if the script lets you.
   - The orchestrator regenerates the audio after merge.

## Slice `cv` — skeleton that sticks to the body (worktree `.claude/worktrees/cv`, branch `claude/dd-cv`)
Owns:
- `src/services/cv/MediapipePoseView.web.tsx`, `src/services/cv/webPoseBinding.web.ts`;
- `src/components/SkeletonOverlay.web.tsx`, `src/components/SkeletonOverlay.tsx`, `src/components/FilmStage.tsx`;
- `src/domain/pose/skeleton.ts`;
- their tests.

1. **Spatial misalignment (main bug).** The live web `<video>` uses `objectFit: 'cover'`
   (`MediapipePoseView.web.tsx` ~line 58), but `projectSkeleton` maps normalized landmarks straight onto the overlay
   box. Whenever the box aspect ≠ the camera aspect, the dots drift off the body (always on a laptop).
   - Fix it robustly: read `videoWidth`/`videoHeight` and apply the same cover transform (scale + crop offsets) in the
     projection, or size the stage to the video aspect.
   - Mirroring must still match for the front camera.
   - Add pure unit tests for the cover math (16:9 video in 4:3 box, 4:3 in 9:16, mirrored).
2. **Film Mode** (`FilmStage.tsx`, `contentFit="contain"`): make sure the projection uses the letterboxed video rect, not
   the full stage, and that the pose timestamp lookup matches the video's `currentTime` (check for an offset or units
   bug in the cursor).
3. **Real skeleton on web.** The web overlay draws only dots.
   - Draw bones + joints with `react-native-svg` (installed, works on web): lime bones (`colors.skeletonBone`) with a
     soft glow and cyan joints, matching native.
4. **Smoothness.** Light temporal smoothing of joint positions (e.g. One-Euro filter or a critically damped lerp per
   animation frame) so the skeleton glides without visible lag: keep it under 1 frame of delay at 30 fps for fast feet.
   Keep the `PoseFrame` contract unchanged.

## Slice `viewer3d` — interactive 3D frames (worktree `.claude/worktrees/viewer3d`, branch `claude/dd-viewer3d`)
Owns:
- `src/screens/FramesScreen.tsx`;
- new `src/components/FrameViewer3D.web.tsx` + `src/components/FrameViewer3D.tsx` (native fallback = existing image gallery);
- new `scripts/build-frame-glb.py`;
- their tests.

1. **`scripts/build-frame-glb.py`** (Python with trimesh, available as `python`):
   - Read the assembled rev-0.5 STLs from `D:\company ideas\pitch-iq-mvp\hardware\glasses\exports\rev-0.5\FieldVZN\_assembly\`
     (`P1_front.stl`, `A_arm_left.stl`, `A_arm_right.stl`, `P2_band_left.stl`, `P3_band_right.stl`; gitignored in your
     worktree, so take the path as an argument with that default).
   - Decimate to ~40–60k faces total if a decimator is available, otherwise skip.
   - Centre the model and orient it Y-up for three.js. Keep the parts as separate named nodes (front, arm_left,
     arm_right, band_left, band_right).
   - Write `public/models/fieldvzn.glb` (gitignored; Expo web serves `public/` at the site root). Keep it ≤ 3 MB.
2. **`FrameViewer3D.web.tsx`**: three.js (`three` + `three/examples/jsm` OrbitControls/GLTFLoader) in a canvas.
   - Lighting: studio, with a soft key light, rim light and ground contact shadow.
   - Interaction:
     - slow auto-rotate that pauses on drag;
     - drag to orbit, scroll or pinch to zoom (clamped);
     - double-click to reset.
   - Colourways chips: Obsidian matte, Frost white, Lime-accent (arms lime), Carbon + cyan; using token colours.
   - **Exploded view** toggle: animate the parts apart and back.
   - Hotspot labels:
     - "106° side view";
     - "Hinged arms";
     - "Nose saddle";
     - "Strap-back band";
     - "Sensor pod — Concept preview".
   - Loading state, and a graceful fallback to the static image when WebGL or the GLB is missing.
   - Dispose renderer, geometries and listeners on unmount. Handle resize and devicePixelRatio (cap 2).
3. **`FramesScreen.tsx`**: hero layout.
   - The viewer is big, with the name "FieldVZN Shield", a one-line pitch, spec chips, the existing variant gallery as a
     secondary strip, the waitlist CTA, and the line "Unvalidated display prototype — not eye protection".
   - Responsive: two columns on a laptop (viewer left, details right); stacked on a phone.
4. **Tests**: mock three/GLTF in jest. Test the fallback path, colourway selection, explode toggle and testIDs.
   - Run the script once and confirm with `npx expo export --platform web` that `dist/models/fieldvzn.glb` exists
     (then delete `dist`).

## Slice `ux` — product-grade shell, onboarding and results (worktree `.claude/worktrees/ux`, branch `claude/dd-ux`)
This slice goes to the designer agent. Owns:
- `src/theme/tokens.ts` (additive only; the palette values stay);
- `src/components/HudPrimitives.tsx`, `NavBackButton.tsx`, `OvrSticker.tsx`;
- `src/screens/OnboardingScreen.tsx`, `OVRCardScreen.tsx`, `GroupSessionScreen.tsx`, `HighlightShareScreen.tsx`;
- `src/navigation/**`, `App.tsx`;
- their tests.

Do NOT touch `CombineDrillScreen.tsx` or `FramesScreen.tsx`. Keep every existing `HudPrimitives` export and its props
compatible: other slices use them, so add props or variants rather than change them.

1. Write `DESIGN.md` (short) first.
2. Then lift the whole look from wireframe to product:
   - elevation and layered surfaces (Carbon cards on Obsidian with subtle borders and gradients and glow on lime CTAs);
   - a clear type scale;
   - icons or glyphs where it helps;
   - press and hover states;
   - entrance motion (Reanimated, already installed; respect reduced motion).
3. **Laptop friendly:** a responsive shell.
   - Content is max-width ~1100 and centred.
   - Use multi-column layouts at ≥ 900 px.
   - Show hover states and a visible keyboard focus.
   - Enter submits forms, and nothing stretches edge to edge on a wide screen.
4. **Onboarding:**
   - Open with a landing or hero step that "invests" the user: the promise ("Your AI football coach. Train anywhere.
     Get rated like a pro."), 3 benefit tiles, and a strong CTA.
   - **Auto-advance:** after 4 year digits, focus moves to the month. Accept a 1–2 digit month, and Enter continues.
   - Keep the neutral age gate (empty inputs, no default), consent and the COPPA/BIPA wording unchanged in meaning
     (`npm run check:compliance` must pass).
   - Persona picker cards with personality: a short sample line per coach.
5. **OVR card, squad, share:** make them feel like a game card and a leaderboard (rank medals, avatars or initials, the
   user's row highlighted, a celebratory reveal on the OVR).
6. Add a simple **home or hub** if navigation needs one (Train / My card / Squad / Gear) as a tab or nav bar. The Combine
   and Frames screens keep their routes.

## Slice `drill` — walkthrough + glasses POV (worktree `.claude/worktrees/drill`, branch `claude/dd-drill`)
Owns:
- `src/screens/CombineDrillScreen.tsx`;
- new `src/components/DrillWalkthrough.tsx`, new `src/components/GlassesPovStage.tsx` (+ `.web.tsx` if needed);
- their tests.

Use the existing `HudPrimitives` and `SkeletonOverlay` as they are.

1. **Walkthrough before every drill** (skippable after the first time, using local state):
   - a "How it works" sheet with an animated demo of the move: loop the existing `mockPoseGenerator` frames through
     `SkeletonOverlay` on a small stage, so the user sees the motion. Ball Mastery = toe taps; Shuttle = 5-10-5 cuts.
   - 3 short steps: setup (phone at hip height, 2–3 m away, full body visible), the move, and what's scored;
   - a "Ready" button, then a big 3-2-1 countdown;
   - a "How to" button on the drill screen reopens it.
2. **Glasses POV mode** (a fourth source chip next to Simulate/Film/Live, labelled "Glasses POV — Concept preview"):
   - A full-bleed first-person view framed by a lens-shaped mask (two lens openings with a soft dark frame edge, roughly
     the FieldVZN front silhouette).
   - Behind it: the device camera on web if allowed (`getUserMedia` with environment facing on phones), otherwise an
     animated pitch background (moving turf stripes + cones in SVG/Views).
   - Inside the lenses, an AR HUD driven by the simulated drill (`mockPoseGenerator` + drill engine, as in Simulate):
     rep or touch counter, timer ring, pace meter, coach caption, and cyan target markers. Lime/cyan, subtle glow.
   - A small "Concept preview — simulated HUD" tag.
3. Make the drill screen itself look like a product: a hero header per drill and a big live counter. Stay
   laptop-friendly (stage left, stats right at ≥ 900 px).
