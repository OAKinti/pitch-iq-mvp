# PRINT ORDER — PitchIQ Frames **Volley** (Rev-0.1, FDM display print)

> **Unvalidated display prototype — not eye protection.** Non-functional demo model; do not wear for play.

Variant axes: half_rim, brow 2.0 mm, 5-base (R 106.0 mm, wrap at pupils 17.3°), swept lower edge, straight_anchor, pod: temple_integrated, colour tip: yes, colourway black_lime.

## Printer settings (all parts)
- Material: **matte PLA** (PETG also fine). Main colour: **matte black**; accent parts: **lime / neon green**.
- Nozzle 0.4 mm · layer **0.12–0.16 mm** (0.12 for the frame looks best) · **3–4 walls** (perimeters) · top/bottom 5 layers · infill 25 % gyroid (most parts are nearly all-wall anyway).
- Supports: **organic/tree, only where noted below**, 'touching buildplate' where possible, 50° overhang threshold.
- Bed: every part fits **220 × 220** (and 180 × 180); Z ≤ 60 mm as oriented. STLs are already in print orientation (mm, centred, sitting on Z = 0).
- Total time: ~2.7 h **ESTIMATE** from volume (4.0 mm³/s effective) — slice for the real number. Can be split over 2 plates (frame alone first).

## Parts

| file | qty | colour | bbox as printed (x × y × z mm) | volume cm³ | orientation | supports |
|---|---|---|---|---|---|---|
| `frame.stl` | 1 | matte black | 148.0 × 42.4 × 30.0 | 8.39 | Brow DOWN on the bed (upside-down, front view upright, curve standing vertical). | Tree/organic supports ONLY under the hinge-block undersides and the endpiece/rim overhangs (touching buildplate only; 50° threshold). The lens slot and boss pocket open upward — no support inside them. Add a 5–8 mm brim: tall thin curved wall. |
| `arm_r.stl` | 1 | matte black | 10.0 × 71.5 × 8.5 | 2.26 | Lying on its OUTER face. | Straight arms: no supports. Wrap arms: organic supports under the lifted tip only. |
| `arm_l.stl` | 1 | matte black | 10.0 × 71.5 × 8.5 | 2.26 | Lying on its OUTER face (mirror of arm_r). | Same as arm_r. |
| `tip_r.stl` | 1 | lime / neon green | 31.0 × 35.5 × 10.3 | 4.49 | Lying on its side. | No supports (sleeve cavity bridges < 5 mm). |
| `tip_l.stl` | 1 | lime / neon green | 31.0 × 35.5 × 10.3 | 4.49 | Lying on its side. | No supports. |
| `rx_insert.stl` | 1 | matte black | 108.6 × 39.7 × 18.2 | 1.93 | Front face DOWN. | Organic supports under the ring outer ends and the post (rings are angled to the wrap). |
| `nose_pad.stl` | 1 | lime / neon green | 20.1 × 25.7 × 8.0 | 1.49 | Front face DOWN. | No supports. |
| `sensor_pod.stl` | 1 | lime / neon green | 13.0 × 26.3 × 12.8 | 2.58 | Outer face DOWN, pin up. | No supports. |

Plus, not printed: lens (cut from sheet, see below) and one 20–25 mm elastic strap (~35 cm).

## Lens
1. Print `lens_template_Volley_A4.pdf` or `_Letter.pdf` at **100 % / actual size**; check the 50 mm bar with a ruler.
2. Tape it under 0.5–1.0 mm clear PETG or acetate sheet (design value 1.0 mm; slot is 1.3 mm). Cut on the line with sharp scissors; smooth edges with 400-grit.
3. Optional: tint with window film for a 'shield' look. `lens_flat.dxf` (mm) is the same outline for a laser/vinyl cutter.

## Assembly (no glue needed; a drop of CA is optional)
1. Remove supports; clean the lens slot under the brow with a 1 mm card if needed.
2. **Lens:** bow the cut lens slightly more than the frame curve, slide its top edge UP into the brow groove from below, then let it relax so the outer corners seat in the endpiece slots; the upper side edges sit behind the side-rim lip (rear-open rabbet), lower edge free.
3. **Arms:** push each arm's peg (2.4 × 6.0 mm) straight into the socket at the back of the hinge block (0.3 mm clearance press/slip fit). If loose: one layer of tape on the peg or a CA drop.
4. **Colour-pop tips:** slide each tip sleeve over the square end of its arm until it stops (0.3 mm clearance).
5. **Rx insert:** hook the centre post up into the pocket on the back of the brow; rings sit ~1 mm behind the lens (display only — no Rx lenses supplied).
6. **Nose pad:** press its top pocket onto the peg under the Rx bridge.
7. **Sensor pod (dummy):** press its pin into the hole on the LEFT arm's outer face (near the hinge). USB-C shape faces back. Empty shell — no electronics.
8. **Strap:** thread a 20–25 mm elastic strap through both anchor slots (26 × 3.5 mm), fold back ~25 mm and stitch or use a slide buckle.

## Gates (from gates.json, run by build.py)
- valid / single solid / volume > 0 / watertight (all parts): **True**
- fits 220 bed & Z ≤ 60: **True**
- arm↔frame interference mm³: **{'frame~arm_r': 0, 'frame~arm_l': 0}**; all assembled pairs zero: **True**
- wrap at pupils: 17.3° (target 15–18°; in target: True)

## Safety note
Display model for the demo only. **Not eye protection**, not impact-tested, not certified (ASTM F803 / F3164). PLA can shatter into sharp pieces; do not wear it for sport. Sharp scissors / CA glue: adult supervision.
