# HW-V3 — FieldVZN Shield rev-0.4 (owner feedback on the printed rev-0.3 P1)

Unvalidated display prototype — not eye protection. Never "protective", "header-proof", "impact-rated".
Printers: 3 x Original Prusa MK3.5/MK3.5S, 0.4 nozzle, bed 250 x 210 x 220, PLA (black). Print files must be ready by
~8 AM Dec 8 and finish by ~1 PM (demo 4:30 PM). Generator: copy/extend `hardware/glasses/shield.py` (SDF + marching
cubes + exact manifold3d booleans; ring coordinates s = arc length, n = outward normal offset, z = height).
Coordinates: X right, Y forward, Z up; cornea apex plane Y = 0, pupils X = ±32, Z = 0; design headform brow ellipse
78 x 100 centred (0, −88), glabella Y = +12 at Z = +18.

## Owner feedback on the printed rev-0.3 front (P1) and decisions
1. **See-through lenses.** Filament cannot change, so the lens areas become OPEN apertures (one per eye, wrapping
   round to the side). Rev-0.3 was a solid 2.25 mm shield.
2. **No lens-to-frame transition / structural weakness.** Rev-0.3 had a 0.6 mm V-groove line + thinning (2.25 → 1.8 mm
   side panel) where the front lens met the side shield, then an abrupt step into the 4.5 mm arm. Owner: "the lens
   should fully wrap around and then transition to the frame at around 120° or more". Interpretation (to confirm in
   review): the lens opening wraps round onto the side of the face, and the frame meets the arm/hinge with an open,
   gradual blend (no crease, no groove, no thin panel; any corner between lens face and frame ≥ 120° included angle),
   wall thickness ramping 2.25 → 4.5+ over ≥ 15 mm.
3. **Logo:** an eye outline with the letters **VZN** as the pupil, on BOTH arms (replaces the eye-shaped sensor
   windows). Side text: **FieldVZN** (one arm, behind the eye). No other brand text (remove PITCHIQ).
4. **Fit:** "very slightly too wide" → 6 mm narrower overall (3 mm per side); "slightly shallow curve" → deeper wrap
   (front base radius 100 → ~88 mm). Keep cornea ≥ 12 mm, glabella ≥ 4 mm clearance.
5. **Edges:** "underside slightly sharp, top slightly flat" — concern is a ball strike. Rounder lower edge (full-round
   bead ≥ R2), softer top (top is the print bed, so it stays straight in elevation; give it large 45° bevels so the
   flat is ≤ 2.5 mm wide).
6. **Hinges + nose seat:** arms become separate hinged parts (fold inward); integrated nose pads/flanges so the frame
   seats on the nose. Back band (rev-0.3 P2/P3 ratchet buckle + haptic pod) clips onto the arm ends as before; with
   the hinge, band tension pulls the arms onto the sides of the head.
7. Camera window top-centre stays; haptic pod with 3 dots on the band stays.

## Proposed construction (5 parts over 3 printers)
- **P1 front** (printer 1): shield ring from nose to ~15 mm past the side shield; two open lens apertures; brow bar
  ≥ 7 mm tall; lower rim ≥ 4.5 mm tall with a full-round bead; bridge; nose flanges; hinge knuckle at each end.
  Printed upside-down on the flat top edge (as rev-0.3). The lens aperture "ceilings" in print (= the lens bottom
  edges) would be 50–80 mm unsupported spans along a thin curved wall, so each aperture is printed with a **0.9 mm
  knock-out skin** (fused to the brow edge, 0.25 mm air gap under the lower rim, 0.4 mm gap at the sides) that the
  owner pops out after printing. No slicer supports.
- **A-L / A-R arms** (printer 2, both on one plate): printed RIGHT-SIDE-UP on their flat bottom edge (Z = +14) so the
  arm's hinge knuckle sits on the bed; rev-0.3 receiver pockets at the rear (open at the top, as before). Eye+VZN logo
  debossed on both outer faces, FieldVZN on the right arm; recesses sheared for right-side-up printing.
- **Hinge:** vertical axis at the arm root, 2 knuckles: P1 knuckle on top (Z 20.15–26, on P1's bed), arm knuckle
  below (Z 14–19.85, on the arm's bed), 0.3 mm gap. Pin = a 12 mm piece of 1.75 mm filament: Ø1.95 hole in P1
  (grip), Ø2.15 in the arm (turns). Axis 1.75 mm from the inner face in a local 6 mm hinge boss; flat end faces on the
  outer side stop the arm opening past straight; folds inward ≥ 90°.
- **P2 / P3 back band** (printer 3, both on one plate): rev-0.3 buckle and hooks, regenerated for the new ring.
- Nose flanges: plates along the notch edges, extending ≤ 9 mm toward the face, deep at the bottom and tapering to 0 at
  Z ≈ −2 with ≥ 45° top slope (prints without support upside-down).

## Gates (generator must FAIL the build if violated)
Watertight single body per STL; fits 250 x 210 with brim; overhang (off-bed, > 50° from vertical) small and explained
per part; wall p5 ≥ 1.6 mm; text/logo stroke ≥ 0.6 mm; cornea ≥ 12, glabella ≥ 4, temple clearance ≥ 2 (arms rest on
the head by design now), ear-top ≥ 8; assembled interference 0 at the nominal size; hinge clearance 0.3; band sizes
540–600 in range.

## Review questions
Is the knock-out skin the right way to get open apertures without supports? Is the 2-knuckle filament-pin hinge strong
enough for a display/wear prototype, and is "arm knuckle bottom, front knuckle top" correct for the print orientations?
Is the nose-flange approach sensible without a nose scan? Anything in the interpretation of feedback item 2 that looks
wrong? Anything that risks the 8 AM file / 1 PM print deadline?
