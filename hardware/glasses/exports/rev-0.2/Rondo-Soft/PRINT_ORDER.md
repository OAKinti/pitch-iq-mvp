# PRINT ORDER — PitchIQ Frames **Rondo-Soft** (Rev-0.2, FDM display print)

> **Unvalidated display prototype — not eye protection.** Non-functional demo model; do not wear it for play. Rounded, low-profile edges designed with contact sports in mind; impact testing next.

Rondo, softened: full thin rim, brow wall 1.6 mm, 5-base (R 106.0 mm, wrap at pupils 17.3° — in the 15–18° target), swept lower edge, straight arms moulded in one piece with the frame, flush strap paddles = lime / neon green colour-pop tips. Every external edge is rounded (min R 1.5 mm; brow top and arm outer faces R 2).

## Printer settings (all parts)
- Material: **matte PLA**. Main colour **matte white** (frame, Rx insert); accent **lime / neon green** (tip_r, tip_l, nose_pad).
- Nozzle 0.4 mm · layer **0.12–0.16 mm** (0.12 on the frame shows the rounds best) · **3–4 walls** · top/bottom 5 layers · infill 25 % gyroid (most sections are all-wall).
- Supports: organic/tree, **only where noted**, 'touching buildplate', 50° threshold.
- STLs are already in print orientation (mm, centred, on Z = 0). Every part fits 220 × 220 and 180 × 180 beds; tallest part Z = 58.8 mm (≤ 60).
- Time **ESTIMATE ~2.1 h at 0.16 mm (≈ 2.7 h at 0.12 mm)**, of which the frame is ~1.4 h; volume-based (4.0 mm³/s, ×1.5 on the frame for arm supports) — slice for the real number. Plate 1: frame alone. Plate 2: tips (lime) + nose pad (lime); plate 3: Rx insert (white) — or print the white Rx with the frame.
- PLA ≈ 23 g (solid-volume upper bound).

## Parts

| file | qty | colour | bbox as printed (x × y × z mm) | volume cm³ | orientation | supports |
|---|---|---|---|---|---|---|
| `frame.stl` | 1 | matte white | 156.1 × 110.5 × 58.8 | 13.20 | Brow DOWN (upside-down, front view upright). One piece with both arms. | Organic/tree supports 'touching buildplate' under both arms (they float ~13 mm above the bed) and under the rounded brow strip; 8 mm brim (the rounded brow leaves a ~1 mm flat contact line). Lens slot and Rx pocket open upward — no support inside them. |
| `tip_r.stl` | 1 | lime / neon green | 32.0 × 16.8 × 3.6 | 0.85 | Outer face DOWN (flat), puzzle socket vertical. | No supports. |
| `tip_l.stl` | 1 | lime / neon green | 32.0 × 16.8 × 3.6 | 0.85 | Outer face DOWN (mirror of tip_r). | No supports. |
| `rx_insert.stl` | 1 | matte white | 108.6 × 39.7 × 18.2 | 1.93 | Front face DOWN. | Organic supports under the ring outer ends and the post. |
| `nose_pad.stl` | 1 | lime / neon green | 20.1 × 25.7 × 8.0 | 1.39 | Front face DOWN. | No supports. |

Plus, not printed: lens (cut from sheet) and one **20–25 mm elastic strap** (~35 cm). `assembly.step` holds the assembly (Rx insert as true BRep; rounded parts as faceted solids — for smooth renders use the STLs).

## Lens
1. Print `lens_template_Rondo-Soft_A4.pdf` or `_Letter.pdf` at **100 % / actual size**; check the 50 mm bar. 5-base flat pattern is 150.3 mm wide.
2. Cut 0.5–1.0 mm clear PETG/acetate (design 1.0 mm; slot 1.3 mm) on the line; smooth the edge with 400-grit. `lens_flat.dxf` (mm) is the same outline for a cutter.

## Assembly (no glue needed; CA optional where noted)
1. Remove supports from under the arms and the brow; clean the lens slot with a 1 mm card if needed.
2. **Lens:** bow it slightly more than the frame curve, slide the top edge UP into the brow groove, let the outer corners seat in the end slots, then press the sides/lower edge in from behind so they sit behind the rim lip.
3. **Colour-pop tips:** each arm ends in a round puzzle knob. Lay the arm flat, hold the lime tip in the same plane and press it on **sideways** (perpendicular to the arm face) until the seam is flush. Strap pull runs along the arm and is carried by the knob; a drop of thin CA on the seam stops the tip from popping out sideways.
4. **Rx insert:** hook the centre post up into the pocket on the back of the brow (rings sit ~1 mm behind the lens; display only — no Rx lenses supplied).
5. **Nose pad:** press its top pocket onto the peg under the Rx bridge.
6. **Strap:** thread the 20–25 mm elastic through each paddle slot (26 × 3.5 mm, rounded edges) from the inside, fold back ~25 mm and stitch or use a slide buckle. The paddle lies flat against the head; nothing stands more than 3.6 mm proud of the arm's head-side face.

## Gates (from gates.json, run by build.py)
- valid / watertight / volume > 0 (all parts): **True** (frame True, tip_r True, tip_l True, lens True, rx_insert True, nose_pad True)
- fits 220 bed & Z ≤ 60: **True**; all assembled pairs interference 0 mm³: **True** (tip puzzle fit 0.15 mm/side)
- min external edge radius: **1.5 mm by construction** (rounded-profile build; the only unrounded edges are the internal lens slot, the Rx-post pocket and the flush tip seam)
- strap-anchor protrusion: **3.6 mm** (limit 4.0; Rondo tip sleeve 7.8 mm thick)
- forward projection from the eye plane: 21.59 → **20.56 mm (-4.8 %)** — −20 % target not met (see CHANGELOG Rev-0.2)
- wrap at pupils: 17.3° (in target: True)
- sampled wall p5: frame 1.58, tip_r 2.95, tip_l 2.95, rx_insert 1.97, nose_pad 2.32 mm — the frame's sub-1.6 samples are all on the rounded lens-aperture lip tips (1.6 mm wall with a 1.5 mm round); run the slicer's thin-wall preview on the frame.

## Safety note
Display model for the demo only. **Unvalidated display prototype — not eye protection**: not impact-tested, not certified (ASTM F803 / F3164). PLA can break into sharp pieces; do not wear it for sport. Sharp scissors / CA glue: adult supervision.
