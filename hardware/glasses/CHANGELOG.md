# CHANGELOG — PitchIQ Frames (hardware/glasses)

Unvalidated display prototype — NOT eye protection (not tested to ASTM F803 / F3164).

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
