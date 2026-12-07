"""Write exports/rev-0.1/<name>/PRINT_ORDER.md (+ copy STLs, STEP, DXF, PDF templates) for picked variants.
Rev-0.2 rounded-profile variants (spec soft=True, e.g. Rondo-Soft) go to exports/rev-0.2/<name>/.

Usage: run.sh hardware/glasses/print_order.py Strike Volley ...
"""
from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import params as P  # noqa: E402
from summary import est_minutes, FLOW_MM3_S, SUPPORT  # noqa: E402

SRC = HERE / "exports" / "range"
DST = HERE / "exports" / "rev-0.1"

ORIENT = {
    "frame": ("Brow DOWN on the bed (upside-down, front view upright, curve standing vertical).",
              "Tree/organic supports ONLY under the hinge-block undersides and the endpiece/rim overhangs "
              "(touching buildplate only; 50° threshold). The lens slot and boss pocket open upward — no support inside them. "
              "Add a 5–8 mm brim: tall thin curved wall."),
    "arm_r": ("Lying on its OUTER face.", "Straight arms: no supports. Wrap arms: organic supports under the lifted tip only."),
    "arm_l": ("Lying on its OUTER face (mirror of arm_r).", "Same as arm_r."),
    "tip_r": ("Lying on its side.", "No supports (sleeve cavity bridges < 5 mm)."),
    "tip_l": ("Lying on its side.", "No supports."),
    "rx_insert": ("Front face DOWN.", "Organic supports under the ring outer ends and the post (rings are angled to the wrap)."),
    "nose_pad": ("Front face DOWN.", "No supports."),
    "sensor_pod": ("Outer face DOWN, pin up.", "No supports."),
}
ACCENT = {"tip_r", "tip_l", "sensor_pod", "nose_pad"}
COLOR_NAME = {"matte_black": ("matte black", "matte black"), "white": ("matte white", "matte white"),
              "white_lime": ("matte white", "lime / neon green"),
              "black_lime": ("matte black", "lime / neon green"), "black_cyan": ("matte black", "cyan")}


def write(name):
    src = SRC / name
    r = json.loads((src / "gates.json").read_text())
    s = r["spec"]
    if s.get("soft"):
        return write_soft(name, src, r, s)
    out = DST / name
    out.mkdir(parents=True, exist_ok=True)
    for f in list(src.glob("*.stl")) + [src / "assembly.step", src / "lens_flat.dxf"] + list(src.glob("lens_template_*.pdf")):
        if f.name == "lens_flat.stl":
            continue
        shutil.copy2(f, out / f.name)
    main_c, acc_c = COLOR_NAME[s["colorway"]]
    parts = [k for k in r["parts"] if k not in ("lens", "lens_flat")]
    t_est = est_minutes(r["parts"], s)
    L = [f"# PRINT ORDER — PitchIQ Frames **{name}** (Rev-0.1, FDM display print)", "",
         "> **Unvalidated display prototype — not eye protection.** Non-functional demo model; do not wear for play.", "",
         f"Variant axes: {s['rim']}, brow {s['brow_t']} mm, {s['base']}-base (R {r['wrap']['R_mm']} mm, wrap at pupils "
         f"{r['wrap']['wrap_at_pupils_deg']}°), {s['lower']} lower edge, {s['arm']}, pod: {s['pod']}, colour tip: "
         f"{'yes' if s['color_tip'] else 'no'}, colourway {s['colorway']}.", "",
         "## Printer settings (all parts)",
         "- Material: **matte PLA** (PETG also fine). Main colour: **" + main_c + "**; accent parts: **" + acc_c + "**.",
         "- Nozzle 0.4 mm · layer **0.12–0.16 mm** (0.12 for the frame looks best) · **3–4 walls** (perimeters) · "
         "top/bottom 5 layers · infill 25 % gyroid (most parts are nearly all-wall anyway).",
         "- Supports: **organic/tree, only where noted below**, 'touching buildplate' where possible, 50° overhang threshold.",
         "- Bed: every part fits **220 × 220** (and 180 × 180); Z ≤ 60 mm as oriented. STLs are already in print orientation "
         "(mm, centred, sitting on Z = 0).",
         f"- Total time: ~{t_est / 60:.1f} h **ESTIMATE** from volume ({FLOW_MM3_S} mm³/s effective) — slice for the real number. "
         "Can be split over 2 plates (frame alone first).", "",
         "## Parts", "",
         "| file | qty | colour | bbox as printed (x × y × z mm) | volume cm³ | orientation | supports |",
         "|---|---|---|---|---|---|---|"]
    for k in parts:
        p = r["parts"][k]
        o, sup = ORIENT.get(k, ("", ""))
        col = acc_c if (k in ACCENT and s["colorway"] in ("black_lime", "black_cyan")) else main_c
        bx = " × ".join(f"{v:.1f}" for v in p["bbox_print"])
        L.append(f"| `{k}.stl` | 1 | {col} | {bx} | {p['volume_mm3'] / 1000:.2f} | {o} | {sup} |")
    L += ["",
          "Plus, not printed: lens (cut from sheet, see below) and one 20–25 mm elastic strap (~35 cm).", "",
          "## Lens",
          f"1. Print `lens_template_{name}_A4.pdf` or `_Letter.pdf` at **100 % / actual size**; check the 50 mm bar with a ruler.",
          f"2. Tape it under 0.5–1.0 mm clear PETG or acetate sheet (design value {P.LENS_SHEET_T} mm; slot is "
          f"{P.LENS_SHEET_T + 2 * P.SLOT_CLEARANCE_RADIAL:.1f} mm). Cut on the line with sharp scissors; smooth edges with 400-grit.",
          "3. Optional: tint with window film for a 'shield' look. `lens_flat.dxf` (mm) is the same outline for a laser/vinyl cutter.", "",
          "## Assembly (no glue needed; a drop of CA is optional)",
          "1. Remove supports; clean the lens slot under the brow with a 1 mm card if needed.",
          "2. **Lens:** bow the cut lens slightly more than the frame curve, slide its top edge UP into the brow groove from below, "
          "then let it relax so the outer corners seat in the endpiece slots" + (
              {"rimless_look": ". The lower edge stays free (rimless look).",
               "half_rim": "; the upper side edges sit behind the side-rim lip (rear-open rabbet), lower edge free.",
               "full_thin_rim": "; press the sides/lower edge in from behind so they sit behind the rim lip (rear-open rabbet)."}[s["rim"]]),
          f"3. **Arms:** push each arm's peg ({P.PEG_W} × {P.PEG_H} mm) straight into the socket at the back of the hinge block "
          f"(0.3 mm clearance press/slip fit). If loose: one layer of tape on the peg or a CA drop.",
          ]
    if s["color_tip"]:
        L.append("4. **Colour-pop tips:** slide each tip sleeve over the square end of its arm until it stops (0.3 mm clearance).")
    L += [f"{5 if s['color_tip'] else 4}. **Rx insert:** hook the centre post up into the pocket on the back of the brow; "
          "rings sit ~1 mm behind the lens (display only — no Rx lenses supplied).",
          f"{6 if s['color_tip'] else 5}. **Nose pad:** press its top pocket onto the peg under the Rx bridge.",
          ]
    n = 7 if s["color_tip"] else 6
    if s["pod"] != "none":
        L.append(f"{n}. **Sensor pod (dummy):** press its pin into the hole on the LEFT arm's outer face "
                 f"({'near the hinge' if s['pod'] == 'temple_integrated' else 'just ahead of the strap anchor'}). USB-C shape faces back. "
                 "Empty shell — no electronics.")
        n += 1
    L += [f"{n}. **Strap:** thread a 20–25 mm elastic strap through both anchor slots ({P.STRAP_SLOT_H:.0f} × {P.STRAP_SLOT_W} mm), "
          "fold back ~25 mm and stitch or use a slide buckle.", "",
          "## Gates (from gates.json, run by build.py)",
          f"- valid / single solid / volume > 0 / watertight (all parts): **{r['summary']['valid_manifold_positive']}**",
          f"- fits 220 bed & Z ≤ 60: **{r['summary']['bed220_z60']}**",
          f"- arm↔frame interference mm³: **{r['summary']['arm_frame_interference']}**; all assembled pairs zero: "
          f"**{r['summary']['interference_zero']}**",
          f"- wrap at pupils: {r['wrap']['wrap_at_pupils_deg']}° (target 15–18°; in target: {r['wrap']['in_target']})", "",
          "## Safety note",
          "Display model for the demo only. **Not eye protection**, not impact-tested, not certified (ASTM F803 / F3164). "
          "PLA can shatter into sharp pieces; do not wear it for sport. Sharp scissors / CA glue: adult supervision.", ""]
    (out / "PRINT_ORDER.md").write_text("\n".join(L), encoding="utf-8")
    print("wrote", out / "PRINT_ORDER.md")


SOFT_ORIENT = {
    "frame": ("Brow DOWN (upside-down, front view upright). One piece with both arms.",
              "Organic/tree supports 'touching buildplate' under both arms (they float ~13 mm above the bed) and under "
              "the rounded brow strip; 8 mm brim (the rounded brow leaves a ~1 mm flat contact line). Lens slot and "
              "Rx pocket open upward — no support inside them."),
    "tip_r": ("Outer face DOWN (flat), puzzle socket vertical.", "No supports."),
    "tip_l": ("Outer face DOWN (mirror of tip_r).", "No supports."),
    "rx_insert": ("Front face DOWN.", "Organic supports under the ring outer ends and the post."),
    "nose_pad": ("Front face DOWN.", "No supports."),
}


def write_soft(name, src, r, s):
    out = HERE / "exports" / "rev-0.2" / name
    out.mkdir(parents=True, exist_ok=True)
    for f in list(src.glob("*.stl")) + [src / "assembly.step", src / "lens_flat.dxf"] + list(src.glob("lens_template_*.pdf")):
        shutil.copy2(f, out / f.name)
    main_c, acc_c = COLOR_NAME[s["colorway"]]
    so = r["soft"]
    parts = [k for k in r["parts"] if k != "lens"]
    t_est = est_minutes(r["parts"], s)
    vol = sum(r["parts"][k]["volume_mm3"] for k in parts)
    fr = r["parts"]["frame"]
    t_frame = fr["volume_mm3"] / FLOW_MM3_S / 60 * 1.5 + 4
    L = [f"# PRINT ORDER — PitchIQ Frames **{name}** (Rev-0.2, FDM display print)", "",
         "> **Unvalidated display prototype — not eye protection.** Non-functional demo model; do not wear it for play. "
         "Rounded, low-profile edges designed with contact sports in mind; impact testing next.", "",
         f"Rondo, softened: full thin rim, brow wall {s['brow_t']} mm, {s['base']}-base (R {r['wrap']['R_mm']} mm, wrap at pupils "
         f"{r['wrap']['wrap_at_pupils_deg']}° — in the 15–18° target), swept lower edge, straight arms moulded in one piece with "
         f"the frame, flush strap paddles = {acc_c} colour-pop tips. Every external edge is rounded "
         f"(min R {so['min_external_radius_mm']} mm; brow top and arm outer faces R 2).", "",
         "## Printer settings (all parts)",
         f"- Material: **matte PLA**. Main colour **{main_c}** (frame, Rx insert); accent **{acc_c}** (tip_r, tip_l, nose_pad).",
         "- Nozzle 0.4 mm · layer **0.12–0.16 mm** (0.12 on the frame shows the rounds best) · **3–4 walls** · top/bottom 5 layers · "
         "infill 25 % gyroid (most sections are all-wall).",
         "- Supports: organic/tree, **only where noted**, 'touching buildplate', 50° threshold.",
         "- STLs are already in print orientation (mm, centred, on Z = 0). Every part fits 220 × 220 and 180 × 180 beds; "
         f"tallest part Z = {max(r['parts'][k]['bbox_print'][2] for k in parts):.1f} mm (≤ 60).",
         f"- Time **ESTIMATE ~{t_est / 60:.1f} h at 0.16 mm (≈ {t_est * 1.3 / 60:.1f} h at 0.12 mm)**, of which the frame is "
         f"~{t_frame / 60:.1f} h; volume-based ({FLOW_MM3_S} mm³/s, ×1.5 on the frame for arm supports) — slice for the real number. "
         "Plate 1: frame alone. Plate 2: tips (lime) + nose pad (lime); plate 3: Rx insert (white) — or print the white Rx with the frame.",
         f"- PLA ≈ {vol / 1000 * P.PLA_DENSITY_G_CM3:.0f} g (solid-volume upper bound).", "",
         "## Parts", "",
         "| file | qty | colour | bbox as printed (x × y × z mm) | volume cm³ | orientation | supports |",
         "|---|---|---|---|---|---|---|"]
    for k in parts:
        p = r["parts"][k]
        o, sup = SOFT_ORIENT.get(k, ("", ""))
        col = acc_c if k in ACCENT else main_c
        bx = " × ".join(f"{v:.1f}" for v in p["bbox_print"])
        L.append(f"| `{k}.stl` | 1 | {col} | {bx} | {p['volume_mm3'] / 1000:.2f} | {o} | {sup} |")
    L += ["",
          "Plus, not printed: lens (cut from sheet) and one **20–25 mm elastic strap** (~35 cm). `assembly.step` holds the "
          "assembly (Rx insert as true BRep; rounded parts as faceted solids — for smooth renders use the STLs).", "",
          "## Lens",
          f"1. Print `lens_template_{name}_A4.pdf` or `_Letter.pdf` at **100 % / actual size**; check the 50 mm bar. "
          f"5-base flat pattern is {r['wrap']['lens_flat_width_mm']} mm wide.",
          f"2. Cut 0.5–1.0 mm clear PETG/acetate (design {P.LENS_SHEET_T} mm; slot {P.LENS_SHEET_T + 2 * P.SLOT_CLEARANCE_RADIAL:.1f} mm) "
          "on the line; smooth the edge with 400-grit. `lens_flat.dxf` (mm) is the same outline for a cutter.", "",
          "## Assembly (no glue needed; CA optional where noted)",
          "1. Remove supports from under the arms and the brow; clean the lens slot with a 1 mm card if needed.",
          "2. **Lens:** bow it slightly more than the frame curve, slide the top edge UP into the brow groove, let the outer "
          "corners seat in the end slots, then press the sides/lower edge in from behind so they sit behind the rim lip.",
          "3. **Colour-pop tips:** each arm ends in a round puzzle knob. Lay the arm flat, hold the lime tip in the same plane and "
          "press it on **sideways** (perpendicular to the arm face) until the seam is flush. Strap pull runs along the arm and is "
          "carried by the knob; a drop of thin CA on the seam stops the tip from popping out sideways.",
          f"4. **Rx insert:** hook the centre post up into the pocket on the back of the brow (rings sit ~1 mm behind the lens; "
          "display only — no Rx lenses supplied).",
          "5. **Nose pad:** press its top pocket onto the peg under the Rx bridge.",
          f"6. **Strap:** thread the 20–25 mm elastic through each paddle slot ({P.STRAP_SLOT_H:.0f} × {P.STRAP_SLOT_W} mm, rounded "
          "edges) from the inside, fold back ~25 mm and stitch or use a slide buckle. The paddle lies flat against the head; "
          f"nothing stands more than {so['strap_anchor']['protrusion_beyond_head_face_mm']} mm proud of the arm's head-side face.", "",
          "## Gates (from gates.json, run by build.py)",
          f"- valid / watertight / volume > 0 (all parts): **{r['summary']['valid_manifold_positive']}** "
          f"({', '.join(f'{k} {v['mesh_watertight']}' for k, v in r['parts'].items())})",
          f"- fits 220 bed & Z ≤ 60: **{r['summary']['bed220_z60']}**; all assembled pairs interference 0 mm³: "
          f"**{r['summary']['interference_zero']}** (tip puzzle fit {P.SOFT_JOINT_CLEAR} mm/side)",
          f"- min external edge radius: **{so['min_external_radius_mm']} mm by construction** (rounded-profile build; the only "
          "unrounded edges are the internal lens slot, the Rx-post pocket and the flush tip seam)",
          f"- strap-anchor protrusion: **{so['strap_anchor']['protrusion_beyond_head_face_mm']} mm** (limit {so['strap_anchor']['limit_mm']}; "
          f"Rondo tip sleeve 7.8 mm thick)",
          f"- forward projection from the eye plane: {so['forward_projection_mm']['rondo']} → **{so['forward_projection_mm']['soft']} mm "
          f"({so['forward_projection_mm']['change_pct']:+.1f} %)** — −20 % target not met (see CHANGELOG Rev-0.2)",
          f"- wrap at pupils: {r['wrap']['wrap_at_pupils_deg']}° (in target: {r['wrap']['in_target']})",
          f"- sampled wall p5: {', '.join(f'{k} {v['wall_sample']['p5']:.2f}' for k, v in r['parts'].items() if v.get('wall_sample'))} mm "
          "— the frame's sub-1.6 samples are all on the rounded lens-aperture lip tips (1.6 mm wall with a 1.5 mm round); run the "
          "slicer's thin-wall preview on the frame.", "",
          "## Safety note",
          "Display model for the demo only. **Unvalidated display prototype — not eye protection**: not impact-tested, not certified "
          "(ASTM F803 / F3164). PLA can break into sharp pieces; do not wear it for sport. Sharp scissors / CA glue: adult supervision.", ""]
    (out / "PRINT_ORDER.md").write_text("\n".join(L), encoding="utf-8")
    print("wrote", out / "PRINT_ORDER.md")


if __name__ == "__main__":
    for v in sys.argv[1:]:
        write(v)
