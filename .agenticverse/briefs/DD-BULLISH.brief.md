# DD-BULLISH — product-grade "career + streak + feed" UI round (demo Tue Dec 8, 4:30 PM)

## Why
The owner wants the app to feel like a finished consumer product. They want it to borrow the feel of three app genres:

- **A football career mode:** a career hub, player level and potential, attribute growth, trophies, a season feel.
- **A language-learning streak app:** daily streaks, XP, a daily goal ring, a path of lessons with locked steps,
  celebratory moments, and a warm, encouraging coach voice.
- **A running/fitness social app:** an activity feed with kudos, stat graphs, and personal-best callouts.

Take the *feel* only. **Never write a real brand or product name** (no FIFA, EA, Duolingo, Strava, Nike, …) in the UI,
strings, comments or file names, and copy no mascots, artwork or trade dress. Use original names: "Career", "Streak",
"Daily goal", "Kudos", "Season 1", "Trophy cabinet".

## Shared numbers (already on trunk; do not edit)
- `src/domain/progress` exports:
  - `xpForResult`, `levelFromXp`, `levelTitle`, `streakDays`, `bestStreakDays`;
  - `dailyGoalProgress`, `summarizeProgress(results, now, goal?)`, `potentialOvr(ovr, age|null, sessions)`;
  - `DEFAULT_DAILY_GOAL`, `DAILY_GOAL_OPTIONS`, `LEVEL_TITLES`.
- Use `summarizeProgress(results, new Date())` from `useAppState().results` so every screen shows the same XP, level,
  streak and goal.
- Use `DEFAULT_DAILY_GOAL`. Do not add state fields to `AppStateContext` (nobody owns state in this round).

## Rules (all slices)
- Read `DESIGN.md` and use `src/components/HudPrimitives.tsx`:
  - `Reveal`, `Columns`, `Avatar`, `Pill`, `useIsWide`, `useInteractive`, `focusRingStyle`;
  - also `GradientFill`, `Icon` and the existing tokens.
- **Tokens only:** `npm run lint:tokens` must pass.
  - New tokens: append **one** object at the very END of `src/theme/tokens.ts`, named after your slice (`careerTokens`,
    `feedTokens`, `drillfxTokens`).
  - Do not edit existing tokens. This keeps the three merges conflict-free.
- Don't change existing exports in `HudPrimitives.tsx`, `Icon.tsx`, `GradientFill.tsx`.
  - Put new shared bits in a NEW file under `src/components/<slice>/`.
  - If you need a new icon, draw it inline in your own component.
- **Keep every existing `testID` and every existing test passing.**
  - Do not edit or delete existing tests to make them pass.
  - Add tests for your new screen or components (RNTL 14: `render`/`fireEvent` are async, so `await` them).
  - Every new interactive element gets a `testID`.
- **Motion:**
  - Count-ups, ring fills, confetti or flame pulses use Reanimated or `Animated`.
  - Respect reduced motion: `AccessibilityInfo.isReduceMotionEnabled`, or the existing `Reveal` pattern.
  - Nothing may block a tap.
- **Responsive:**
  - Phone at 390 px and laptop at 1440 px.
  - In a narrow `Columns` stack, don't give children `flex: 1` or centred `alignItems`: they collapse.
- **Copy tone:**
  - Warm, short, specific, coach-like ("3 days in a row. Your touch is getting sharper.").
  - No fake claims about hardware: anything not built yet is labelled "Concept preview".
- **Data:**
  - Squad and feed entries are demo data and must be labelled as such ("Demo squad").
  - Never call the glasses protective or safety eyewear.

## Workflow and deadline
- Work only in your worktree (an absolute path is given in your task).
  - `node_modules` is a junction: don't run `npm install`.
  - Your branch already exists.
- **Commit early and often, and commit before screenshots.**
  - HARD DEADLINE: your final commit must be in by **15:25 local time** (check with `date +%H:%M`).
  - At 15:20 stop adding features, make sure `npm run typecheck && npx jest <your tests> && npm run lint:tokens` pass,
    and commit.
  - Unfinished polish is fine; a broken build is not.
- Verify:
  - `npm run typecheck`;
  - `npx jest` for your tests plus the existing screen tests you touched (`src/__tests__/ui/`);
  - `npm run lint:tokens`.
  - Run the full `npm run verify` once at the end if time allows.
- Screenshot (optional, only if time allows):
  1. `npx expo export --platform web --output-dir dist-<slice>`.
  2. `npx --yes serve dist-<slice> -s -l <port>`. Ports: career 8101, feed 8102, drillfx 8103.
  3. `"C:\Users\senas\AppData\Local\ms-playwright\chromium_headless_shell-1255\chrome-headless-shell-win64\chrome-headless-shell.exe" --disable-gpu --hide-scrollbars --run-all-compositor-stages-before-draw --virtual-time-budget=15000 --window-size=390,844 --screenshot=<scratch png> http://localhost:<port>/`
  - Put screenshots and `dist-*` outside git, or delete them before your last commit. NEVER commit PNG, MP3, MP4, GLB
    or `dist`.
- Final reply: the commit hash, the files changed, the new testIDs, and anything left unfinished.
