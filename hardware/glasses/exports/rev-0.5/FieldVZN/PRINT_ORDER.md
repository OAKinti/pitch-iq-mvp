# FieldVZN Shield rev-0.5 — print order

**Unvalidated display prototype — not eye protection.**

Generator: `hardware/glasses/fieldvzn.py --voxel 0.25` (all gates PASS, see `gates.json`).

Changes from rev-0.4, from the owner's notes (soccer use):

- **Bigger lens openings.** They wrap 20 mm further round to the side and the top edge is 2 mm higher. The field of view
  from the eye goes from **83° → 106° to the side** and 35° → 37° upward; downward stays 31°.
- **Gradual arm transition.**
  - The front's lower edge now sweeps up into the arm line over 36 mm. The angle where it meets the arm is **133°**;
    rev-0.4 had a near-vertical step at 119°.
  - The plan-view corner radius is larger (22 → 34 mm).
  - The hinge moved back from the corner onto the straight part of the arm, so the front flows into the arm and the
    hinge sits behind the sweep.
- **Softer bottom.**
  - The lower edge is one smooth curve; the cheek wave is gone.
  - All outline corners are rounded at 4–6 mm.
  - The lower rim is now a round 5 mm bead with no sharp edge facing your cheek. It reaches no closer to your face than
    rev-0.4, and a 1 mm rolled lip on the outside makes it look and feel softer.
  - The lens-opening edges are rounded at about R2 on the rim.
- **Nose bridge saddle.**
  - A ledge over the top of the nose notch reaches about 10 mm back with a round Ø5 mm cushion that rests on the bridge
    of the nose.
  - The side nose pads are deeper and wider (9 mm deep, 6.5 mm wide).
- **Logo.** The eye + VZN logo now sits on the front's side pieces, both sides, just behind the lens openings.
  FIELDVZN is on the right arm, behind the eye.
- Unchanged: the hinge (pins, 1.7 mm stop face), the back band, the camera window, and all fit clearances.

## Back band reprint (Dec 8, replaces printer 3's file below)

The original band file failed in two ways:

- **Early:** the band stands on its 3.6 mm edge, the file had no brim, and the edge lifted or tipped over.
- **At the very end:** the last layers are tiny islands that had no time to cool, and they melted.

The new files are in `gcode_200C/`. Each also has a plain `.gcode` copy there.

| Printer | File | Time | Filament |
|---|---|---|---|
| **A** | `Band_P3_right_200C_brim_tower.bgcode` (right half + a Ø14 mm cooling tower) | 1 h 55 m | 19.5 g |
| **B** | `Band_P2_left_200C_brim.bgcode` (left half) | 35 m | 5.4 g |

What changed:

- **Brim:** 8 mm, inside and outside.
- **First layer:** 15 mm/s, bed 65 °C, then 60 °C.
- **Temperature:** 210 °C first layer, then **200 °C**.
- **Slower walls:** 25 mm/s outer, 40 mm/s inner.
- **Travel:** the nozzle lifts 0.4 mm and avoids crossing the walls.
- **Cooling:** every layer takes at least 24 s. The tower is throwaway, and the nozzle visits it each layer so the band's
  tip can cool. Snap it off and bin it.

More files in `gcode_200C/`:

- `Band_P2_P3_200C_brim.bgcode`: both halves on one printer (2 h 14 m), without the tower.
- `Band_P2_left_200C_brim_0.15mm.bgcode`: a finer, slower left half (44 m). Use it if its thin slotted tail wobbles.

Before you start:

1. Wipe the sheet with isopropyl alcohol.
2. Watch the first layer. The brim must be flat and joined on both sides of the band. If a corner lifts, stop, add a thin
   coat of glue stick, and restart.
3. When it's done, let the sheet cool, then peel off the brim. Clean the edge with a knife or sandpaper.

## The three printers (all start at once; everything is done in about 2 h)

Every file is for an Original Prusa MK3.5/MK3.5S with a 0.4 nozzle and PLA. Each file checks the printer and nozzle when
it starts. Files are in `gcode/`. Use the `.bgcode` on the printer, or `plain_gcode_backup/*.gcode` if the printer
refuses the binary file.

| Printer | File | Time | Filament | Supports / brim |
|---|---|---|---|---|
| **1** | `P1_front_MK3.5S_0.4n_PLA_0.20mm_1h54m35s.bgcode` | 1 h 55 m | 25.3 g | **supports inside the lens openings + under the nose saddle and pads** / 6 mm outer brim |
| **2** | `COUPON_hinge_MK3.5S_0.4n_PLA_0.20mm_20m37s.bgcode`, **then** `Arms_left_right_MK3.5S_0.4n_PLA_0.20mm_36m1s.bgcode` | 21 m + 36 m | 3.2 + 9.3 g | none / 4 mm and 5 mm brims |
| **3** | ~~`Band_P2_P3_MK3.5S_0.4n_PLA_0.20mm_1h12m9s.bgcode`~~ (it failed: use the band reprint files above) | 1 h 12 m | 21.3 g | none / none |

Settings (already in the files, nothing to change):

- Prusa "0.20mm STRUCTURAL @MK3.5", **4 perimeters**, 15 % grid infill.
- Generic PLA @MK3.5: **230 °C first layer, 220 °C after, bed 60 °C**.
- P1 supports: snug style, 0.2 mm top gap, 3 interface layers, 0.5 mm side gap. They come out cleanly.

Orientation (already in the files):

- P1 and the band print **upside-down** on their flat top edge.
- The arms print **right-side-up** on their flat bottom edge, so FIELDVZN reads correctly and the hinge knuckle sits on
  the bed. The eye logos on the front's side pieces are shaped for the front's upside-down print.

## The coupon (printer 2, 21 min): what it tells you

The coupon holds three test pieces:

- a copy of P1's right hinge end;
- a copy of the right arm's hinge end;
- a small block with 3 pin holes, marked by 1, 2 or 3 notches: Ø1.85, Ø1.95 and Ø2.05 mm.

Push a piece of filament into each hole:

- **Hinge test:** pin the two hinge ends together exactly as in Assembly step 3. The arm should swing smoothly inward. It
  should stop firmly when straight.
- **If the pin is too tight in the P1 end** (it won't go in by hand, or it kinks): the real P1 hole (Ø1.95 = the 2-notch
  hole) will be the same. Open it by twisting a **2.0 mm drill bit by hand**, or push the pin in with a twisting motion.
- **If the pin is loose in the P1 end:** in the real assembly, put a tiny drop of super glue on the **top 2 mm** of the pin
  only (step 3). It must never reach the arm.
- None of this stops the other printers. P1 and the band are already running.

## After printing

1. **P1:** snap off the brim. Pull the supports out of each lens opening with pliers, starting in the middle and working
   outwards. Peel the supports from under the nose saddle and the nose pads, and smooth the saddle's round cushion with fine sandpaper. Clean the lower edges of the openings with a hobby knife or
   fine sandpaper. Watch your fingers on the knife.
2. **Arms and coupon:** snap off the brims. Check that both hinge holes are clear. A 2.0 mm drill bit twisted by hand
   cleans them.

## Assembly

1. **Pins:** cut **two 11 mm pieces** of straight 1.75 mm PLA filament. Square the ends with a knife. Lightly bevel one end
   of each.
2. **Hinge layout:** the arm's knuckle is the **lower** half of the hinge. P1's knuckle is the **upper** half, and its hole
   is closed at the top.
3. **Join each arm:**
   - Hold P1 the right way up and slide the arm's knuckle in **under** P1's knuckle so the holes line up.
   - From **underneath**, push the pin (bevelled end first) up through the arm (it turns freely, Ø2.25) and into P1 (snug,
     Ø1.95) until it stops at the top. It ends flush with the arm's underside.
   - Use the coupon results above if the pin is tight or loose.
4. The arms fold **inward** behind the lenses. When opened, they stop firmly at straight on a 1.7 mm flat stop face.
5. **Back band:** same as rev-0.3. Buckle first: push P2's slotted tail, saw-tooth facing out, into P3's rail until it
   clicks.
6. **Hooks:** press P3's front T-hook straight down into the **right arm's** receiver pocket until the nub snaps in. Do the
   same with P2 and the **left arm**. The band pulls the arms gently onto the sides of the head.

## Fit (on the 562 mm design headform)

Clearances:

- cornea → lens plane **16.0 mm**;
- glabella → brow **9.1 mm**;
- temples **4.9 mm**;
- ear-top line → lowest edge **14.0 mm**;
- back band **3.6 mm**.

Each hinge allows about 3° of outward play, so for bigger heads the arms open slightly and the band takes up the rest.

The band ratchet works as in rev-0.3: 13 clicks, 5 mm each.

| head circumference (mm) | 540 | 550 | 562 | 570 | 580 | 590 | 600 |
|---|---|---|---|---|---|---|---|
| click (0 loosest … 12 tightest) | 10 | 9 | 8 | 7 | 6 | 5 | 4 |

Wear it with the brow rim off the forehead and the saddle's round cushion resting on the bridge of the nose. If it
sits too low or presses, a 1–2 mm stick-on foam or silicone pad on the saddle adjusts it.

## What is checked (gates.json)

- Each part is one watertight body and fits the 250 x 210 bed with its brim.
- Assembled interference is 0.
- Hinge gaps are 0.30 mm.
- Walls: p5 ≥ 1.6 mm; knuckle wall 1.88 mm; stop wall 1.7 mm.
- Logo and text strokes are ≥ 0.6 mm: VZN 1.04 mm, FIELDVZN 0.72 mm.
- Overhangs on the arms and band are ≤ 15 mm².
- The fit clearances above.
- The field of view: to the side ≥ 100°, up ≥ 33°, down ≥ 30°.
- The arm transition angle is ≥ 120°.
- The eye logo is clear of the lens opening and the wall ramp.

Three design reviews were run: Gemini design_review rounds 1–3 (`.agenticverse/triage/`).

**Not validated:** impact, a real nose fit (no nose scan; the pads are shaped from typical numbers), and hinge wear.
