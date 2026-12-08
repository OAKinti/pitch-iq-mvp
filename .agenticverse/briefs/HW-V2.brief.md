# HW-V2 — "Pitch Shield" (Rev-0.3): owner-directed wraparound frame, 3 printed parts

Owner's direction (Dec 7, 9:35 PM). The owner wants files printing ASAP on three FDM printers. Speed matters,
but every part must be printable without failure and must fit a real adult head. Deliver incrementally.

## Sources (read these first)
- `hardware/glasses/reference/*.jpeg` (10 photos). Whiteboard sketch, cardboard prototype (front shield + ring band),
  back strap with haptic sensor, slide buckle, and a pair of safety glasses with smoke side shields + thicker arms.
- Existing generator code: `hardware/glasses/soft.py` (SDF + marching-cubes rounded parts, watertight, proven),
  `build.py`, `params.py`, `render.py`, `print_order.py`, `lens_template.py`, `run.sh` (pinned toolchain).
- Do NOT download or reproduce any third-party product model (the owner linked a Meshy model of a branded smart
  sunglass). Category cues only (one-piece wraparound shield, soft edges, smooth shield-to-arm transition, thicker
  arms). No brand names or copied signature details anywhere (geometry, names, text).

## Design intent (owner's words, interpreted)
1. **Curved wraparound lens** like a one-piece sport shield, with **soft edges** everywhere (min external radius 1.5 mm).
2. **Technology placement from the cardboard prototype**:
   - **Camera**: top centre of the front, on the brow above the nose bridge (recessed round window Ø8–10 with a soft
     bezel; NO protruding dome; any feature must print without supports in the chosen orientation).
   - **Sensor "eye" windows**: an almond/eye-shaped recessed window on the OUTER face of each arm, just behind the side
     shield (~15–30 mm behind the arm root).
   - **Logo**: "PITCHIQ" debossed 0.4–0.5 mm on the outer face of one arm (right), behind the eye window. Debossed,
     not embossed (prints cleanly on a vertical wall).
   - **Back haptic sensor pod**: an oval pod (≈ 40 × 16 mm, two small dot dimples) on the back band, centred at the back
     of the head, on the OUTER face (inner face stays smooth against the head).
   - **"Smaller buckle"** adjustment: at the back, where the two back-band halves overlap.
3. **Sides styled like safety-glass side shields**: the shield wraps ≈ 90° each side into a **side-shield panel** (reads as
   a separate side lens: a raised 0.6 mm perimeter bead or a 0.6 mm groove line where front lens meets side panel, plus
   2–3 rounded horizontal vent slots ≈ 10–14 × 1.6 mm, bridgeable). The side panel's lower edge sweeps up so the panel
   **flows smoothly into a thicker arm** (no step, no block).
4. **Back attachment like the cardboard prototype**: the arms continue past the ears; a rigid back band closes the ring
   around the back of the head, with adjustment.

## Fit (non-negotiable: "large enough to fit on a person's head")
Coordinates (mm): X = right(+)/left, Y = forward(+), Z = up(+). Origin: midpoint between pupils, Y=0 at the corneal
apex plane, Z=0 at pupil height. Pupils at X=±32.
- Design headform at the **brow plane (Z ≈ +18)**: glabella at Y=+12. Head plan contour = ellipse, centre (0, −88),
  semi-axes 78 (X) × 100 (Y) → breadth 156, length 200, circumference ≈ 562. Size the ring for heads with brow-plane
  circumference **540–600 mm** via the back adjustment (≥ ±20 mm of travel, 5 mm detent pitch).
- **Clearances**: shield inner surface ≥ 12 mm ahead of the cornea at the pupils and ≥ 4 mm ahead of the glabella at
  brow level. Side panels / arms: inner face ≥ 4 mm outside the head contour (temples). The band never touches the
  face; it bears on the sides/back of the head.
- **Arm height**: arms and band run at brow level, **Z ≈ +10 … +26**, so they pass ABOVE the ears (ear top ≈ pupil
  height). Report the vertical clearance above the ear-top line (Z=0 at Y=−80…−110) — target ≥ 8 mm.
- **Shield height** ≈ 46–50 mm at the centre (top edge ≈ Z +26, lower edge ≈ Z −22 under the pupils); nose notch at the
  bottom centre is **triangular / gothic** (≈ 30 mm wide at the edge, apex ≈ Z −4, apex radius 4), so it prints
  without support upside-down or upright. Lower edge must clear the cheeks: sweep it up toward the sides.
- Arm/band cross-section: height 16 mm at the root tapering to 12 mm at the back band; thickness 4.5 mm (arms) /
  3.5 mm (back band). Shield thickness 2.0 mm (≥ 5 perimeters at 0.4 nozzle); side panels 1.8 mm.

## Parts (exactly 3 STLs, one per printer, each a single body)
- **P1 FRONT**: shield + side shields + both arms, one piece. Arms end ≈ 100 mm behind the cornea (Y ≈ −100) in a
  **rounded receiver loop / slot** for the back band.
- **P2 BACK-LEFT**: left back-band half. Front end locks into the left arm receiver (hook/tongue: slide in, positive
  stop, no glue required; 0.25 mm clearance/side). Rear end overlaps the right half at the back centre.
- **P3 BACK-RIGHT**: right back-band half with the **haptic pod** and the **buckle**: a rounded keeper loop that the
  P2 tongue slides through, with a row of detent holes/bumps at 5 mm pitch (≥ 9 positions) for size. Make it
  impossible to fall apart while worn, and possible to adjust with fingers.
All parts are planar bands (vertical walls along a plan curve). **Print orientation must be chosen so that no part needs
supports except where unavoidable.** Preferred: P1 printed **upside-down (brow/arm top edges on the bed)** — arms sit
on the bed, the shield hangs upward, and the nose notch opens at the top of the print. Put a 4–6 mm flat on bed-contact
edges (soft radius on the others; 0.4 mm chamfer at the bed to fight elephant foot). P2/P3 printed flat on their
band edge. **Every part must fit a 220 × 220 mm bed and ≤ 200 mm Z** (also report fit on a 180 × 180 bed).

## Printability gates (add to the generator; FAIL the build if violated)
- Watertight, single solid, volume > 0 per part; assembled interference 0 between parts at the nominal size.
- Fits 220 × 220 × 200; reports 180 × 180 fit.
- Min wall ≥ 1.6 mm (sampled p5; report), min feature ≥ 0.8 mm; debossed text stroke ≥ 0.6 mm.
- **Overhang check** in print orientation: report the area of downward-facing surfaces steeper than 50° from vertical
  that are NOT on the bed; target ≈ 0 for P2/P3 and only small, bridgeable regions on P1 (vent slots ≤ 2 mm tall,
  camera bezel). Report numbers per part.
- **Fit check** against the headform above: min clearance face/temples/back, ear-top clearance, adjustment range of
  circumference achieved (mm), at minimum and maximum buckle positions.
- Joint check: tongue/receiver clearance 0.2–0.3 mm per side; detent engagement ≥ 0.6 mm.

## Outputs
- `hardware/glasses/exports/rev-0.3/PitchShield/` → `P1_front.stl`, `P2_back_left.stl`, `P3_back_right.stl`,
  `assembly.step` (or faceted), `PRINT_ORDER.md` (per printer: file, filament/colour suggestion, orientation, layer
  0.16–0.20 mm, walls, supports, brim, time + filament estimate, assembly + sizing steps), `gates.json`.
  Filament suggestion: P1 in translucent smoke/black PETG or matte black PLA; P2/P3 matte black or white PLA; lime
  accent optional by colour change only (no extra parts).
- Renders: `renders/rev-0.3/PitchShield_{hero,front,side,top,back,iso}.png` + **`PitchShield_on_head.png`** (assembly
  on the headform ellipsoid, front + side + top) + `PitchShield_print_plates.png` (each part in print orientation on a
  220 bed). Look at them yourself and iterate until the design is clean and true to the references.
- Update `VARIANTS.md` / `CHANGELOG.md`. Commit only source + docs + small JSON/MD. **Never commit PNG/STL/STEP/PDF**
  (git-ignored) and do not modify the tracked `renders/range/contact_sheet.png` (restore it if a build touches it).
- Copy rule: "unvalidated display prototype — not eye protection". Never "protective", "header-proof", "impact-rated".

## Timebox
Print-ready STLs + PRINT_ORDER within ~60 minutes; write files as soon as each part passes. Then polish renders.
