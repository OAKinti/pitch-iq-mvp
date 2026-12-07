# DD-H1 report — PitchIQ Frames design range + FDM display print (Rev-0.1)

**Unvalidated display prototype — NOT eye protection** (not impact-tested, not certified to ASTM F803 / F3164).

## What was built
- **Tooling:** no build123d MCP connected → local-script fallback (rulebook §7). build123d **0.14.0** pinned in
  `hardware/glasses/run.sh` (uv, Python 3.12, + shapely / trimesh / matplotlib / numpy / rtree).
- `hardware/glasses/params.py`: extended with every DD-H1 axis and the FDM rules. Still stdlib-only; `python params.py` prints the checks.
- `hardware/glasses/build.py`: `VariantSpec`, `VARIANTS` (12 variants), `build_variant(spec) -> dict[name, Part]`, exports, gates.
  `main()` exits non-zero on any gate failure.
- Parts per variant: `frame`, `arm_r` / `arm_l` (arm_l is a mirror of arm_r), `tip_r` / `tip_l` (colour-pop sleeves, optional),
  `rx_insert`, `nose_pad`, `sensor_pod` (optional, dummy with a USB-C shape), `lens` (curved, assembly only) and `lens_flat`.
- Fit details: 1.3 mm lens slot (1.0 mm sheet + 0.3) with a 1.6 mm rear lip; 0.3 mm peg/socket press fit at the arms; tip sleeves and
  the Rx clip have 0.3 mm clearance; strap slot is 26 × 3.5 mm for a 20–25 mm strap. No glue is required.
- Helpers: `render.py` (renders), `lens_template.py` (1:1 PDF), `summary.py` (VARIANTS.md + GATES.md), `print_order.py`.

## Variants (12) — all pass all gates
Strike, Captain, Engine, Pivot, Volley, Nutmeg, Overlap, Libero, Rondo, Panenka, Tiki, Gaffer.
The axes for each one are in `hardware/glasses/VARIANTS.md`.

## Gate results (clean `build.py --all` rebuild: exit 0, "ALL GATES PASS")
The tables in `hardware/glasses/exports/range/GATES.md` are generated from each `exports/range/<name>/gates.json`. The log is `exports/range/build_log.txt`.
- **Every part of all 12 variants:** `is_valid` True, 1 solid, volume > 0, watertight tessellated mesh. Re-checked on disk after the rebuild: 0 bad parts.
- **Bed:** every printable part fits 220 × 220 and also 180 × 180 (max XY 148 mm). Z ≤ 60 as oriented; the tallest is the full-rim frame at 58.0 mm.
- **Arm↔frame interference:** 0 mm³ on both sides for every variant. Every overlapping pair of assembled parts is also 0 mm³.
- **Wrap at pupils:** 6-base gives 20.9°, which is outside the 15–18° target. That is flagged per rulebook §2.1, not faked. 5-base gives 17.3°, inside the target.
- **Min wall:** every design-intent wall is ≥ 1.6 mm (params check: rear lip 1.6, rim outer 1.7, socket 1.65/1.85, arm 4.0, peg 2.4, brow ≥ 1.6).
  A ray-sampled wall check (1500 points per part) gives p5 = 1.37–1.59 mm. The low p1/min values come from rays leaving through edges and oblique cut faces, so they are not confirmed thin walls. **Do a slicer thin-wall preview before printing.**

### Coordinator audit (Gemini): 7 of 12 failing
That finding was correct for the first build pass. Both causes were fixed before the clean rebuild above:
1. Swept full-rim frames (Overlap, Rondo) had zero-area sliver faces. Polygons are now simplified once at the source, so shared boundaries are bit-identical.
2. The sensor pod mesh was open at the 3-way fillet corners, and its USB-C cut was in the wrong orientation. The body is now two intersected rounded-rectangle extrusions, and the USB-C shape runs along the pod height.

Also fixed: a fused cut tool that OCC silently ignored. It caused a 659 mm³ frame↔lens overlap on the first Strike build; the cuts are now sequential.
**No variant was dropped.**

## Outputs
- Contact sheet: `hardware/glasses/renders/range/contact_sheet.png` (all 12, 3/4 view, labelled with name and axes, dark background).
- Per variant: `hardware/glasses/renders/range/<name>_{iso,front,side,top}.png`, plus `<name>_hero.png` (transparent, 1200 px, 3/4 view).
  60 per-variant PNGs plus the sheet. The renderer is matplotlib with painter's sorting, so the lens shows faint facet streaks. Hero renders are expected in Fusion 360.
- Exports: `hardware/glasses/exports/range/<name>/`:
  - `assembly.step` (one named body per part)
  - per-part STL in print orientation (mm, 0.01 tolerance)
  - `lens_flat.dxf`
  - `lens_template_<name>_{A4,Letter}.pdf` (1:1 with a 50 mm scale bar)
  - `gates.json`
- `hardware/glasses/VARIANTS.md` (includes print-time ESTIMATES based on volume), `hardware/glasses/CHANGELOG.md` (Rev-0.1, params printout, gate summary, bugs fixed).
- **PRINT_ORDER for the top 4:** `hardware/glasses/exports/rev-0.1/{Strike,Panenka,Volley,Libero}/PRINT_ORDER.md`. Each folder also has a copy of its STLs, STEP, DXF and PDFs.

## Shortlist (execution grounds only — the owner decides taste)
1. **Strike:** rimless 6-base with straight arms. Lowest frame (Z 23.4 mm), straight arms print flat with no supports, fewest parts, about 2.0 h (estimate).
2. **Panenka:** rimless 5-base (wrap 17.3°, in target), straight arms, strap pod and tips. Low frame, about 2.0 h (estimate).
3. **Volley:** half rim 5-base (in target), straight arms, temple pod and lime tips. The strongest "smart-ready" read on the demo table. About 2.7 h (estimate).
4. **Libero:** half rim 6-base, straight arms, no pod. A simple white alternative, about 2.8 h (estimate).

Why the others rank lower on execution:
- **Full rim** (Captain, Overlap, Rondo, Gaffer): the frame is about 58 mm tall in Z, and the lower rim prints as an arch that needs supports.
- **Wrap arms** (Engine, Pivot, Nutmeg, Overlap, Tiki, Gaffer): the arms don't lie flat and need supports under the tip.

## Gaps / not done
- Panto tilt (10°) is not modelled; the cylinder axis is vertical. Vents, bumper and ballast are left out on purpose for the display print.
- Print times are volume estimates, not slicer results. Wall thickness was checked by sampling, not by a slicer preview.
- The lens fit (bow the sheet and slide it up into the brow groove) and the 0.3 mm press fits have not been test-printed. Tape or a drop of CA is the fallback.
- Renders are simple matplotlib renders. I looked at the contact sheet (all 12 iso views) and at sample views: Strike ×4, Captain side, Panenka front, Volley top, Rondo, Gaffer and the Engine hero. I did not open all 61 PNGs one by one.
- `exports/range/<name>/_render_meshes/` holds coarse assembly-position STLs used only for rendering. Do not print them.
- No git commit, per the brief.
