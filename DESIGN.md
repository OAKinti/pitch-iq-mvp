# PitchIQ design system (slice `ux`, demo day 2026-12-08)

Audience: young football players and parents; demoed on a laptop first, iPhone Safari second.
Job of the product's first screen: make the player want a rating, then collect age and consent without friction.
Demo moment: onboarding hero -> drill -> OVR card reveal -> squad leaderboard.

## Principles
1. **Premium sports-tech, dark broadcast.** Owner palette is fixed: Obsidian 950 `#07090B` (app bg), Carbon 850 `#10151A`
   (cards), Frost 100 `#E8EEF2` (text), Lime 500 `#C6FF00` (brand/primary), Cyan 400 `#38E1FF` (live data). Values live
   only in `src/theme/tokens.ts`.
2. **Depth through layers, not decoration.** Obsidian page -> Carbon card (gradient + 1px hairline + top edge light +
   soft shadow) -> raised chips. Glow is reserved for lime CTAs, the OVR number and the user's own row.
3. **One memorable move per screen.** Onboarding: the promise headline. OVR: the reveal. Squad: the podium + "you" row.
4. **Laptop first-class.** Content max 1100 px, centred; two columns from 900 px; nothing stretches edge to edge.
   Hover + visible keyboard focus (cyan outline) on every control; Enter submits forms.
5. **Motion is purposeful.** One staggered entrance per screen (opacity/translate), press feedback, the OVR count-up.
   All of it is skipped with reduced motion.

## Tokens (additive over the frozen palette)
| Group | Tokens |
|---|---|
| Colour | existing + `surfaceGradient*`, `edgeLight`, `focusRing`, `limeBorder`, `cyanBorder`, `podium*` |
| Type roles | display = System/condensed (headlines, numerals), mono (HUD labels, numbers), body = System |
| Type scale | 10 / 12 / 14 / 16 / 18 lead / 20 / 24 heading / 28 / 36 h1 / 44 / 56 / 88 hero |
| Spacing | 2 4 8 12 16 24 32 48 (+ `section` 64) |
| Radius | 4 / 8 / 14 / 20 card / 999 |
| Elevation | `shadows.card`, `shadows.raised`, `shadows.glowAccent`, `shadows.glowTelemetry` |
| Layout | `contentMax` 1100, `contentNarrow` 640, `wideBreakpoint` 900, tab bar 64 |
| Motion | 90 / 160 / 240 / 420 ms, reveal 700 ms, stagger 70 ms |

## Wireframes
```
Onboarding >= 900                          Onboarding < 900
+---------------------------------------+  +------------------+
| PITCHIQ                               |  | PITCHIQ          |
| Your AI football coach.   +---------+ |  | Your AI football |
| Train anywhere.           | Start   | |  | coach. Train...  |
| Get rated like a pro.     | YYYY MM | |  | [tile][tile][t.] |
| [Coach][Rating][Squad]    | [GO]    | |  | +--------------+ |
+---------------------------------------+  | | YYYY  MM  GO | |
                                           +------------------+
OVR card                                   Squad
+--------------------+  +---------------+  +-----------------------------+
|  (82.5) FWD        |  | Attributes    |  | podium 2  [1]  3            |
|  ELITE  count-up   |  | PAC ====  88  |  | rank | avatar | name | OVR  |
|  badges            |  | Style match   |  | you row highlighted + glow  |
+--------------------+  +---------------+  +-----------------------------+
Shell: top bar (wide) PITCHIQ [Train][My card][Squad][Gear]; bottom tab bar on phones.
```

## Constraints honoured
- Age gate stays neutral (empty inputs, no default, no age-cutoff wording). Consent copy unchanged in meaning.
- Hero copy avoids the words/numbers that the neutral-age-gate test forbids.
- Every interactive element has a `testID`; existing testIDs are kept.

## Revisions
- Kept corner brackets only on `accent` panels; default panels are clean cards (brackets everywhere read as wireframe).
- Replaced all-caps mono labels as the only hierarchy with a real type scale (display headlines + mono HUD labels).
