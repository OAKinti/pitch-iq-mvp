# PRINT ORDER — PitchIQ Frames **Libero** (Rev-0.1, FDM display print)

> **Unvalidated display prototype — not eye protection.** Non-functional demo model; do not wear for play.

Variant axes: half_rim, brow 1.6 mm, 6-base (R 88.3 mm, wrap at pupils 20.9°), flat lower edge, straight_anchor, pod: none, colour tip: no, colourway white.

## Printer settings (all parts)
- Material: **matte PLA** (PETG also fine). Main colour: **matte white**; accent parts: **matte white**.
- Nozzle 0.4 mm · layer **0.12–0.16 mm** (0.12 for the frame looks best) · **3–4 walls** (perimeters) · top/bottom 5 layers · infill 25 % gyroid (most parts are nearly all-wall anyway).
- Supports: **organic/tree, only where noted below**, 'touching buildplate' where possible, 50° overhang threshold.
- Bed: every part fits **220 × 220** (and 180 × 180); Z ≤ 60 mm as oriented. STLs are already in print orientation (mm, centred, sitting on Z = 0).
- Total time: ~2.0 h **ESTIMATE** from volume (4.0 mm³/s effective) — slice for the real number. Can be split over 2 plates (frame alone first).

## Parts

| file | qty | colour | bbox as printed (x × y × z mm) | volume cm³ | orientation | supports |
|---|---|---|---|---|---|---|
| `frame.stl` | 1 | matte white | 148.0 × 53.1 × 30.0 | 8.59 | Brow DOWN on the bed (upside-down, front view upright, curve standing vertical). | Tree/organic supports ONLY under the hinge-block undersides and the endpiece/rim overhangs (touching buildplate only; 50° threshold). The lens slot and boss pocket open upward — no support inside them. Add a 5–8 mm brim: tall thin curved wall. |
| `arm_r.stl` | 1 | matte white | 31.0 × 95.0 × 10.2 | 4.22 | Lying on its OUTER face. | Straight arms: no supports. Wrap arms: organic supports under the lifted tip only. |
| `arm_l.stl` | 1 | matte white | 31.0 × 95.0 × 10.2 | 4.22 | Lying on its OUTER face (mirror of arm_r). | Same as arm_r. |
| `rx_insert.stl` | 1 | matte white | 107.3 × 39.7 × 21.5 | 1.95 | Front face DOWN. | Organic supports under the ring outer ends and the post (rings are angled to the wrap). |
| `nose_pad.stl` | 1 | matte white | 20.1 × 25.7 × 8.0 | 1.49 | Front face DOWN. | No supports. |

Plus, not printed: lens (cut from sheet, see below) and one 20–25 mm elastic strap (~35 cm).

## Lens
1. Print `lens_template_Libero_A4.pdf` or `_Letter.pdf` at **100 % / actual size**; check the 50 mm bar with a ruler.
2. Tape it under 0.5–1.0 mm clear PETG or acetate sheet (design value 1.0 mm; slot is 1.3 mm). Cut on the line with sharp scissors; smooth edges with 400-grit.
3. Optional: tint with window film for a 'shield' look. `lens_flat.dxf` (mm) is the same outline for a laser/vinyl cutter.

## Assembly (no glue needed; a drop of CA is optional)
1. Remove supports; clean the lens slot under the brow with a 1 mm card if needed.
2. **Lens:** bow the cut lens slightly more than the frame curve, slide its top edge UP into the brow groove from below, then let it relax so the outer corners seat in the endpiece slots; the upper side edges sit behind the side-rim lip (rear-open rabbet), lower edge free.
3. **Arms:** push each arm's peg (2.4 × 6.0 mm) straight into the socket at the back of the hinge block (0.3 mm clearance press/slip fit). If loose: one layer of tape on the peg or a CA drop.
4. **Rx insert:** hook the centre post up into the pocket on the back of the brow; rings sit ~1 mm behind the lens (display only — no Rx lenses supplied).
5. **Nose pad:** press its top pocket onto the peg under the Rx bridge.
6. **Strap:** thread a 20–25 mm elastic strap through both anchor slots (26 × 3.5 mm), fold back ~25 mm and stitch or use a slide buckle.

## Gates (from gates.json, run by build.py)
- valid / single solid / volume > 0 / watertight (all parts): **True**
- fits 220 bed & Z ≤ 60: **True**
- arm↔frame interference mm³: **{'frame~arm_r': 0, 'frame~arm_l': 0}**; all assembled pairs zero: **True**
- wrap at pupils: 20.9° (target 15–18°; in target: False)

## Safety note
Display model for the demo only. **Not eye protection**, not impact-tested, not certified (ASTM F803 / F3164). PLA can shatter into sharp pieces; do not wear it for sport. Sharp scissors / CA glue: adult supervision.
