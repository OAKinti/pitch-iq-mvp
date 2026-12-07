# DD-H1 — PitchIQ Frames: parametric design range + FDM display print (Demo Day)

Owner: cad-engineer role (Opus). Branch: `claude/demo-day` (shared tree; you only write under `hardware/glasses/**`). Deadline: contact sheet ASAP (target ≤ 3 h), final print files for the owner's pick right after.

## Read first
- `.claude/agents/cad-engineer.md`, `.claude/skills/eyewear-cad-rulebook/SKILL.md` (rules §0, §2, §4 still apply; the SLS/Fuse 1+ print sections are REPLACED by the FDM rules below).
- `hardware/glasses/params.py` (single source of truth — extend it, never bury magic numbers in geometry).

## Product intent (owner's words, paraphrased)
Soccer players hate clunky prescription sports goggles. PitchIQ Frames are an **original "sleek pro minimal" sport wrap** that reads like regular performance sport sunglasses, not goggles. Low profile so it stays on through headers, **elastic strap at the back** for fit (arms end in strap anchors, not long temples), clip-in **Rx insert** behind the shield, and an optional dummy **sensor pod** ("smart-ready": future IMU header counter, USB-C port shape). The demo print is **non-functional display only**.
- Genre inspiration: performance sport wraps. **No brand marks, logos, or copied signature details of any existing product.**
- Copy rule: never "protective"/"header-proof"; PRINT_ORDER and renders captions say "unvalidated display prototype — not eye protection".

## Tooling
- No Fusion MCP is connected to this session. Use build123d: install `uv` (try `scoop install uv`, else `pip install uv`), then `uv run --python 3.12 --with build123d ... hardware/glasses/build.py`. Pin build123d version you used in CHANGELOG.
- Renders: build123d has no raytracer. Produce PNGs offscreen with whatever works on this Windows box (e.g. export STL → `trimesh` + `pyrender`, or `pyvista` offscreen, or matplotlib `Poly3DCollection` as last resort). Shaded, consistent camera, dark background (#07090B) and lime accent (#C6FF00) for accent parts to match app brand. LOOK at every PNG you produce.
- The owner will import `assembly.step` into **Fusion 360** for final appearances/hero renders — STEP must import cleanly (one body per part, named).

## Deliverable 1 — parametric generator + design range
`hardware/glasses/build.py` = generator: `build_variant(spec) -> dict[name, Part]`, `VARIANTS: dict[str, VariantSpec]`. Axes (all in params.py as named options):
- rim: `rimless_look` (thin top brow only, flush lower edge) / `half_rim` / `full_thin_rim`
- brow thickness: 1.6 / 2.0 / 2.5 mm
- base curve: 5 or 6 (6 default)
- lower edge: `flat` / `swept`
- arm: `straight_anchor` / `wrap_anchor` (+ optional separate color-pop tip part)
- sensor pod: `none` / `strap_integrated` / `temple_integrated`
- colorway tag (render only): matte black / white / black+lime / black+cyan

First batch: **10–12 named variants** (seed names: Strike, Captain, Engine, Pivot, Volley, Nutmeg, Overlap, Libero, Rondo, Panenka, Tiki, Gaffer — use what fits). Spread them across the axes so the range is visibly different, all inside the sleek-minimal brief.

Parts per variant: `frame` (shield chassis with lens groove/rim), `arm_l`, `arm_r` (mirror, never model separately; strap slot at the tip sized for a 20–25 mm elastic strap), `rx_insert` (clip-in carrier behind the shield, two small lens rings, nose bridge), `nose_pad` (one piece), `sensor_pod` (if any), `lens_flat` (unrolled per rulebook §3.7).

## Deliverable 2 — FDM display print rules (replace SLS rules)
- Walls ≥ 1.6 mm (2 perimeters @ 0.4 nozzle) everywhere; minimum feature 0.8 mm.
- Fit a 220 × 220 mm bed (also check 180 × 180 for small printers); Z ≤ 60 mm per part as oriented.
- Orientation that minimises supports: frame front-face-down or back-down, arms flat. Overhangs ≤ 50° where possible; note where supports are needed.
- Snap/press fits for arms→frame with 0.3 mm clearance (FDM), or a simple pin; assembly must not need glue except optional.
- Lens: cut from 0.5–1 mm clear PETG/acetate sheet → export `lens_flat.dxf` AND a **1:1 PDF template** (A4/Letter, with a 50 mm scale bar) the owner prints and cuts with scissors.

## Gates (every variant, recorded verbatim)
- `is_valid` / manifold / volume > 0 for every part.
- Bounding boxes vs bed and Z limit; min wall check (sample or `offset` test).
- Wrap at pupils per base curve (from params.py functions).
- Arm↔frame interference = 0.

## Outputs
- `hardware/glasses/renders/range/contact_sheet.png` — grid of ALL variants, 3/4 view, labelled names + key axes, brand dark background.
- `hardware/glasses/renders/range/<name>_{iso,front,side,top}.png` and `<name>_hero.png` (transparent background PNG, 3/4 view, ~1200 px wide) — hero PNGs will be bundled into the app's Frames screen.
- `hardware/glasses/exports/range/<name>/assembly.step` + per-part STL (mm, fine tolerance).
- `hardware/glasses/CHANGELOG.md` — Rev-0.1 entry with params printout and gate outputs.
- `hardware/glasses/VARIANTS.md` — table: name, axes, one-line character description, part list, est. print time (rough: volume-based estimate is fine; say it's an estimate).
- After the owner picks: `hardware/glasses/exports/rev-0.1/<name>/PRINT_ORDER.md` (parts, material PLA/PETG matte black + accent color, orientation, supports, layer 0.16–0.2 mm, infill, est. time, assembly steps, strap + lens steps, safety note). You may prepare PRINT_ORDER for the top 4 now so the pick is instant.

## Don'ts
- Don't touch anything outside `hardware/glasses/**` (and `.agenticverse/briefs/DD-H1.report.md` for your report).
- Don't commit; the orchestrator commits. Don't claim a gate passed that you didn't run.

## Report
Write `.agenticverse/briefs/DD-H1.report.md`: what was built, variant list, gate results, where the contact sheet is, which 4 you'd shortlist on execution grounds (the owner decides taste), anything not done.
