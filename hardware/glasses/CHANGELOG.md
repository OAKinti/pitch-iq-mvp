# CHANGELOG — PitchIQ Frames (hardware/glasses)

Unvalidated display prototype — NOT eye protection (not tested to ASTM F803 / F3164).


## Rev-0.3b — PitchShield P2/P3 refit to the frozen P1 (2026-12-07)

**P1 is frozen.** It is already printing, and `P1_front.stl` is byte-identical (sha256 `dad50bf1…`). `shield.py` now
loads that file and never rewrites it (`FREEZE_P1`). Only P2 and P3 changed:
- Every gate now runs on the **exported STL files**. Each file must hold exactly 1 watertight body
  (`export_clean` drops the zero-volume slivers that only appear on STL reload).
- P2 rear tongue: 1.6 mm prongs either side of a 1.45 mm spring slit, with no chamfer inside the slit. Bed contact is
  1.4 mm. Tooth engagement is 0.7 mm with 0.75 mm slit margin.
- P2/P3 back band rebuilt as concentric arcs centred on the nominal click 7 (~570 mm). It clears the 562 mm headform by
  3.6 mm at nominal.
- Release windows are 3.1 mm wide with a 0.6 mm chamfer on the outer edge.
- The front hook nub interferes 0.45 mm with the existing P1 pocket wall. It sits on a sprung lamella (1.6 mm, 0.6 mm
  slit).
- PRINT_ORDER: STRUCTURAL profile for P1, SPEED for P2/P3, outer brim only, a P1 thin-wall preview check, and the
  600 mm head limitation (the P1 arms flex about 1 mm).
- Renders: front 3/4 hero, charcoal `#2a2d32` with raking light, a new left view, and on_head at nominal on the 562 mm
  headform.

## Rev-0.3 — "PitchShield" (2026-12-07, demo-day print, 3 printers)

**Brief:** `.agenticverse/briefs/HW-V2.brief.md` + owner whiteboard / cardboard prototype photos, then the coordinator's
override (Prusa MK3.5 250 × 210 bed with 6 mm brim, 0.45 mm extrusion multiples, 0.20 mm layers) and the adopted
points of the adversarial design review (`design_review-20261208T025212Z`). Unvalidated display prototype — not eye protection.

**New generator `shield.py`** (+ `shield_render.py`; existing 13 variants untouched). All parts are vertical-walled
bands along one closed plan curve G (front R100 arc, inner face Y +22 at X=0; R22 side-shield corners; arms at inner
X 82→84; R84 back circle so the rear overlap slides concentrically). Ring coordinates (s, n, z) drive SDF macro forms
(soft.py helpers, marching cubes 0.25 mm); every joint / clearance / text feature is an exact manifold3d boolean.
All parts print upside-down on the coplanar Z=+26 top edge (0.4 × 45° bed chamfer), no supports; recesses and
louvres are sheared 45°, SDF flanks 52°, rail roof gabled.

**Review points adopted:** shield inner Y +22; notch apex Z +3, R5, 32 wide; lower edge ≥ −14 by X ±55; arm bottom
Z +14 over the ears; arms to Y −114; 4.5 mm brow rim with the camera in it; drop-in T-hooks (0.30 mm/side, friction
nub); concentric rear overlap, 13 × 5 mm positions; keeper offset beside the pod; 3 pod dimples in a triangle; 14 × 7 eye
windows 0.9 deep; PITCHIQ on the right arm Y −62…−88; exact booleans for joints/text.
**Not adopted (numeric check):** temple width 158 → 154 mm (the 154 taper cuts 0.8 mm into the design headform at
Y −95; arms kept at 164–168 inner = 4.9 mm clearance); U-slotted thumb-lift spring tab on P3 (would need an
unsupported horizontal cantilever in this print orientation) — replaced by a plan-slit spring prong on P2 with a
ratchet tooth released by fingernail through its window; tongue inside P3 — the tongue instead runs inside a closed
U-rail whose inner wall is P3, so the tail never touches the head (stack 8.7 mm vs 8.5 target).

**Gates (all pass):** watertight single bodies; 250 × 210 with 6 mm brim; interference 0, min gaps 0.25–0.30 mm;
wall p5 1.79–1.80; overhang P1 214 mm² (two ≤ 7.8 mm receiver-pocket floor bridges), P2 1.9, P3 0; fit and sizing as
in VARIANTS.md. Known limit: a 600 mm head overlaps the rigid arms by ~1.1 mm per side (arms flex outward).

## Rev-0.2 — "Rondo-Soft" (2026-12-07, demo-day print)

**Brief:** the owner picked Rondo but found the range too blocky for football contact (square-section arms, tall faceted
strap tabs, slab brow with stepped temple notches, sharp corners). Rondo-Soft keeps Rondo's lens shape, full thin rim,
1.6 mm brow wall, swept lower edge, straight arms, Rx insert, nose bridge and white + colour-pop tips. Rounded, low-profile
edges designed with contact sports in mind; impact testing next. Unvalidated display prototype — not eye protection.

**Method change (new `soft.py`, called from `build.py` for `VariantSpec(soft=True)`):** no post-hoc OCC fillets (Rev-0.1
showed open STL edges at 3-way fillet corners). Parts are built from rounded profiles as exact distance fields — plate =
2D outline × thickness with a quarter-round on every edge, smooth unions (add material only in concave corners), exact
rounded intersection for the rabbet / lip ends — and meshed by marching cubes on a 0.2 mm grid (closed iso-surface ⇒
watertight; grid origin offset by an irrational sub-voxel fraction so axis-aligned pocket faces never sit on grid planes,
which otherwise produced 12 non-manifold edges). Frame coordinates are unrolled on the shield cylinder (u = R·θ), so the
radii are true in-surface radii and the lens is the flat pattern wrapped. Rx insert stays the Rev-0.1 BRep (same post /
boss datums); nose pad = same outline and peg pocket rebuilt with R 1.5 edges. New deps in `run.sh`: scipy,
scikit-image, manifold3d (exact mesh-boolean interference), fast-simplification (render/STEP decimation).

**Design changes (all in `params.py` `SOFT_*`)**
- Every external edge rounded: outer front R 2.0 (brow top, sides, lower rim), outer rear R 1.5, aperture lip R 1.5 front/rear,
  rabbet leg and lip ends R 1.5, arm outer face R 2.0 / head face R 1.5, Rx boss R 1.5, front outline in-plane R 2.
- Brow: one continuous curve along the wrap; the endpiece notch is closed with an R 8 closing (upper zone only, nose arch
  untouched); D-section. Rim outside the lens 2.0 → 3.3 mm so the rear leg (3.0 mm) takes R 1.5 on both rear edges.
- Arms: **one piece with the frame** (no hinge block / peg / socket), smooth-union blend k = 5 mm out of the endpiece;
  D-section plate 4.6 → 3.6 mm thick, 10 → 7 mm tall over 60 mm, inner face at x = 69 (138 mm, as Rev-0.1), 4° splay.
- Strap anchor: flush **teardrop paddle** (hull of the slot loop and the joint boss), 26 × 3.5 mm rounded slot for a
  20–25 mm strap, 3.6 mm thick = lies flat on the head. Colour-pop tip = the paddle, joined by an in-plane puzzle knob
  (R 3.0, 3.6 mm neck, 0.15 mm/side) — full-thickness walls, strap pull carried along the arm, CA optional.
- **Base 6 → 5**: wrap at pupils 17.3° (in the 15–18° target; 6-base was 20.9°). Lens flat width 150.3 mm, strain 0.47 %.

**Gate outputs (`run.sh build.py --variant Rondo-Soft`, exit 0, "ALL GATES PASS")** — `exports/range/Rondo-Soft/gates.json`
- Watertight / winding-consistent / single body / volume > 0: frame, tip_r, tip_l, rx_insert, nose_pad, lens — all True.
- Interference (manifold3d exact booleans, all 8 overlapping pairs incl. frame↔tips puzzle and frame↔lens): 0 mm³.
- Bed: frame 156.1 × 110.5 × 58.8 mm brow-down (fits 220 and 180, Z ≤ 60); tips 32 × 16.8 × 3.6.
- Min external radius **1.5 mm by construction** (2.0 on brow top / arm outer faces). Unrounded: internal lens-slot mouth
  (filled by the lens), Rx-post pocket mouth, flush puzzle seam, and the unchanged Rx insert behind the shield.
- Strap-anchor protrusion beyond the arm's head-side face: **3.6 mm** (limit 4; Rondo's tip sleeve section was 7.8 mm).
- Forward projection, eye plane (lens back at the pupils + 13 mm vertex) → frontmost frame point: Rondo 21.59 mm →
  **20.56 mm (−4.8 %). The −20 % target is NOT met** and cannot be with this optic: even the bare lens front surface is
  18.8 mm ahead of the eye plane (−13 %); the rest is the 1.6 mm FDM brow wall + 0.15 slot clearance (standoff 1.75 mm,
  unchanged). −20 % needs the shield ~3 mm closer to the eye (vertex < 12 mm, out of spec) or a 4-base curve (wrap 13.8°,
  out of target). Not faked; flagged for the owner.
- Sampled wall p5: frame 1.58 (Rondo 1.43), tips 2.95, Rx 1.97, nose pad 2.32 mm. A 4000-ray check puts all sub-1.6 frame
  samples on the rounded lens-aperture lip tips (1.6 mm walls with a 1.5 mm round taper there); no thin structural walls.
- Print-time ESTIMATE (volume-based): ~2.1 h at 0.16 mm (~2.7 h at 0.12 mm), frame ~1.4 h of it; ~23 g PLA.
- STEP: Rx insert true BRep; rounded parts as sewn faceted solids (21 MB). Smooth renders: use the STLs.

**Owner reference models:** `hardware/glasses/reference/` did not exist during this revision — nothing folded in yet.

## Rev-0.1 — design range + FDM display print (DD-H1, 2026-12-07)

**Tooling:** build123d **0.14.0** (pinned in `run.sh`), shapely 2.2.0, trimesh 5.2.2, matplotlib 3.11.2, Python 3.12 via `uv`.
No build123d MCP was connected → local script fallback (rulebook §7): `./hardware/glasses/run.sh hardware/glasses/build.py --all`.

**What was built**
- `params.py` extended with the DD-H1 range axes and the FDM rules (SLS rules kept for reference; the demo print uses FDM).
- `build.py`: `VariantSpec`, `VARIANTS` (12), `build_variant(spec) -> dict[name, Part]`. Method: shapely front-view outlines
  extruded along Y ∩ cylindrical shells R = 530/base (outline projected onto the shield cylinder). Parts: `frame`, `arm_l`/`arm_r`
  (arm_l = mirror of arm_r), optional `tip_l`/`tip_r` colour-pop sleeves, `rx_insert`, `nose_pad`, optional `sensor_pod`,
  `lens` (curved, assembly only), `lens_flat` (unrolled R·θ, DXF).
- Lens retention: 1.3 mm slot (1.0 sheet + 0.3) in brow + endpieces with 1.6 mm rear lip; rim zones are rear-open rabbets.
  Arm joint: 2.4 × 6 × 7 mm peg into hinge-block socket, 0.3 mm clearance. Strap slot 26 × 3.5 mm (20–25 mm strap).
- `render.py` (matplotlib Poly3DCollection, ortho, #07090B bg, lime/cyan accents), `lens_template.py` (1:1 PDF A4 + Letter
  with 50 mm bar), `summary.py` (VARIANTS.md + exports/range/GATES.md), `print_order.py` (exports/rev-0.1/<name>/PRINT_ORDER.md).
- `main()` now exits non-zero on any gate failure.

**Bugs found and fixed during Rev-0.1**
1. Fused cut tool (slot ∪ rabbet) silently did nothing in OCC → frame↔lens interference 659 mm³ on Strike. Fix: sequential cuts.
2. Full-rim swept frames (Overlap, Rondo) had zero-area sliver BRep faces → STL not watertight (25 open edges). Cause: per-polygon
   simplify made shared boundaries near-coincident. Fix: simplify once at the source; derived regions reuse exact vertices.
3. Sensor pod: USB-C recess was oriented across the 8 mm side (cut into fillets) and the 3-way fillet corners meshed with
   8 open edges. Fix: USB-C 3.2 × 8.9 mm along the pod height; body = two intersected rounded-rectangle extrusions (no fillet corners).
4. Render: matte black was invisible on #07090B; render tone lifted to #454C56 (render-only).

**Gate outputs (clean `--all` rebuild, exit 0, "ALL GATES PASS" for all 12):** see `exports/range/GATES.md` (generated, verbatim
from each `exports/range/<name>/gates.json`) and `exports/range/build_log.txt`.
- Every part of every variant: `is_valid` True, 1 solid, volume > 0, tessellated mesh watertight.
- Every printable part fits 220 × 220 and 180 × 180; Z ≤ 60 (max: frame 58.0 mm on full-rim 6-base variants).
- Arm↔frame interference 0 mm³ (both sides, all variants); all overlapping assembled-part pairs 0 mm³.
- Wrap at pupils: 6-base 20.9° (outside 15–18° target, flagged per rulebook §2.1, not faked); 5-base 17.3° (in target).
- Min wall: design-intent walls all ≥ 1.6 mm (params report below). Ray-sampled shape-diameter p5 per variant 1.37–1.59 mm;
  low p1/min values are rays exiting through edges/oblique Y-parallel cut faces, not verified thin walls — a slicer
  thin-wall preview is still recommended for the picked variant.

**Parameter printout (`python params.py`)**
```
     radius R (530/base)                        88.3 mm
     shield sagitta (depth of curve)            33.2 mm
     lens flat-pattern width (arc)              158.4 mm
     lens flat-pattern width incl. lip          161.4 mm
 !!  face-form wrap at pupils                   20.9° (target 15–18°)
 OK  lens outer-fibre strain t/2R               1.13 % (PC yield ≈ 6 %)
 !!  cold-curve guideline R ≥ 100·t             R 88.3 vs 200 mm
     ballast cavity per temple (packed shot)    2.60 cm³
 OK  clearance in band                          0.3 mm
       alt base 4: R / wrap / strain            132.5 mm / 13.8° / 0.75 %
       alt base 5: R / wrap / strain            106.0 mm / 17.3° / 0.94 %
       alt base 6: R / wrap / strain            88.3 mm / 20.9° / 1.13 %
     FDM lens sheet strain (6-base)             0.57 %
 OK  FDM rear lip / rim outer wall              1.6 / 1.70 mm
 OK  FDM hinge socket walls x / z               1.65 / 1.85 mm
 OK  FDM arm / peg / brow min                   4.0 / 2.4 / 1.6 mm
 OK  strap slot (20–25 mm strap)                26.0 × 3.5 mm
```
