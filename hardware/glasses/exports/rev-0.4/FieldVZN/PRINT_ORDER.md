# FieldVZN Shield rev-0.4 — print order

**Unvalidated display prototype — not eye protection.**

Generator: `hardware/glasses/fieldvzn.py --voxel 0.25` (all gates PASS, see `gates.json`).

Changes from rev-0.3, from the owner's notes on the printed P1:

- Open lens apertures you can see through. They wrap round to the side and blend into a 12–15 mm pillar before the hinge.
  There is no groove and no thin panel.
- Deeper curve: front radius 100 → 88 mm.
- About 6 mm narrower overall.
- Rounded lower bead. The flat top is softened with 1.0 mm bevels.
- Hinged arms with filament pins.
- Nose pads.
- Eye + VZN logo on both arms, and FIELDVZN on the right arm behind the eye.

## The three printers (all start at once; everything is done in about 1 h 35 min)

Every file is for an Original Prusa MK3.5/MK3.5S with a 0.4 nozzle and PLA. Each file checks the printer and nozzle when
it starts. Files are in `gcode/`. Use the `.bgcode` on the printer, or `plain_gcode_backup/*.gcode` if the printer
refuses the binary file.

| Printer | File | Time | Filament | Supports / brim |
|---|---|---|---|---|
| **1** | `P1_front_MK3.5S_0.4n_PLA_0.20mm_1h32m3s.bgcode` | 1 h 32 m | 20.1 g | **supports inside the lens openings + under the nose pads** / 6 mm outer brim |
| **2** | `COUPON_hinge_MK3.5S_0.4n_PLA_0.20mm_21m0s.bgcode`, **then** `Arms_left_right_MK3.5S_0.4n_PLA_0.20mm_45m22s.bgcode` | 21 m + 45 m | 3.3 + 12.7 g | none / 4 mm and 5 mm brims |
| **3** | `Band_P2_P3_MK3.5S_0.4n_PLA_0.20mm_1h12m3s.bgcode` | 1 h 12 m | 21.3 g | none / none |

Settings (already in the files, nothing to change):

- Prusa "0.20mm STRUCTURAL @MK3.5", **4 perimeters**, 15 % grid infill.
- Generic PLA @MK3.5: **230 °C first layer, 220 °C after, bed 60 °C**.
- P1 supports: snug style, 0.2 mm top gap, 3 interface layers, 0.5 mm side gap. They come out cleanly.

Orientation (already in the files):

- P1 and the band print **upside-down** on their flat top edge.
- The arms print **right-side-up** on their flat bottom edge, so the eye logo reads correctly and the hinge knuckle sits on
  the bed.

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
   outwards. Peel the small supports from under the nose pads. Clean the lower edges of the openings with a hobby knife or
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

Wear it with the brow rim off the forehead and the nose pads resting on the nose.

## What is checked (gates.json)

- Each part is one watertight body and fits the 250 x 210 bed with its brim.
- Assembled interference is 0.
- Hinge gaps are 0.30 mm.
- Walls: p5 ≥ 1.6 mm; knuckle wall 1.88 mm; stop wall 1.7 mm.
- Logo and text strokes are ≥ 0.6 mm: VZN 1.04 mm, FIELDVZN 0.84 mm.
- Overhangs on the arms and band are ≤ 15 mm².
- The fit clearances above.

Two design reviews were run: Gemini design_review rounds 1 and 2 (`.agenticverse/triage/`).

**Not validated:** impact, a real nose fit (no nose scan; the pads are shaped from typical numbers), and hinge wear.
