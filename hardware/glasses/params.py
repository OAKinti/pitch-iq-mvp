"""PitchIQ panoramic shield — single source of truth for every CAD dimension (mm, degrees).

Run `python hardware/glasses/params.py` to print derived values and spec checks.
Stdlib only, so it runs anywhere; build scripts / build123d-mcp sessions import it.
"""
from __future__ import annotations

import math

# ── Shield / optics ───────────────────────────────────────────────────────
SHIELD_WIDTH_PROJECTED = 138.0  # front-view chord width
SHIELD_HEIGHT = 56.0            # along the (vertical) cylinder axis
BASE_CURVE = 6                  # ophthalmic base; R = 530 / base (n = 1.53 convention)
LENS_THICKNESS = 2.0            # clear polycarbonate sheet, cold-bent
PANTO_TILT_DEG = 10.0
FACE_FORM_TARGET_DEG = (15.0, 18.0)
VERTEX_MM = (12.0, 14.0)
PD_MM = 63.0
LENS_LIP_ENGAGEMENT = 1.5       # lens overlap onto the rear lip, per edge

# ── Frame / impact rules ──────────────────────────────────────────────────
BROW_WALL_MIN = 2.5
REAR_LIP_MIN = 2.0
LENS_GROOVE_EXTRA = 0.2         # groove width = LENS_THICKNESS + this
VENT_COUNT = 9
VENT_W = 1.5
VENT_L = 6.0
BUMPER_RECESS = 3.0

# ── Temples ───────────────────────────────────────────────────────────────
TEMPLE_LENGTH = 135.0
BALLAST_G_TOTAL = 25.0
STEEL_SHOT_DENSITY_G_CM3 = 7.8  # packed shot is lower (~4.5–5); see derived value

# ── Print (Formlabs Fuse 1+) ──────────────────────────────────────────────
ASSEMBLY_CLEARANCE = 0.30       # allowed band 0.25–0.35
ASSEMBLY_CLEARANCE_BAND = (0.25, 0.35)
MAX_Z_HEIGHT = 60.0
BED_XY = (165.0, 165.0)
MIN_WALL_NYLON11 = 0.8
MIN_WALL_TPU90A = 1.0
POWDER_ESCAPE_HOLE_MIN = 4.0

# ══ DD-H1 design range — FDM display prototype (Rev-0.1) ══════════════════
# Unvalidated display prototype — NOT eye protection. FDM rules replace the SLS rules above
# for the demo print only. Front-view coords: x = projected chord (138 mm shield), z = up
# (0 = lowest lens point), y = rearward (toward the face). Cylinder axis vertical.

# Options per axis (named, used by build.py VariantSpec)
RIM_OPTIONS = ("rimless_look", "half_rim", "full_thin_rim")
BROW_T_OPTIONS = (1.6, 2.0, 2.5)        # visible front-wall (radial) thickness of brow/rim
BASE_OPTIONS = (5, 6)
LOWER_EDGE_OPTIONS = ("flat", "swept")
ARM_OPTIONS = ("straight_anchor", "wrap_anchor")
POD_OPTIONS = ("none", "strap_integrated", "temple_integrated")
COLORWAYS = {                            # render-only tags: (frame, accent)
    "matte_black": ("#454C56", "#454C56"),
    "white": ("#E6E9EC", "#E6E9EC"),
    "black_lime": ("#454C56", "#C6FF00"),
    "black_cyan": ("#454C56", "#00D8F0"),
    "white_lime": ("#E6E9EC", "#C6FF00"),   # Rev-0.2 Rondo-Soft: white + lime colour-pop tips
}
RENDER_BG = "#07090B"
RENDER_ACCENT = "#C6FF00"

# Lens (display: clear PETG/acetate sheet, scissor-cut, cold-bent into the slot)
LENS_SHEET_T = 1.0                # 0.5–1.0 mm sheet; 1.0 default
SLOT_CLEARANCE_RADIAL = 0.15      # per side → slot = sheet + 0.3 mm (FDM)
SLOT_CLEARANCE_INPLANE = 0.30     # around the lens outline
LIP_T = 1.6                       # rear lip behind the lens in the brow/endpiece zone
GROOVE_DEPTH = 3.0                # lens engagement up into the brow

# Front-view outline
BROW_H = 8.0                      # visible brow band height (front view)
TOP_FLAT_HALF = 40.0              # brow top is flat for |x| ≤ this
TOP_DROP = 8.0                    # brow top drop at the endpiece tip
END_OUT = 5.0                     # endpiece extends beyond the 69 mm half-chord
END_W = 8.0                       # endpiece width inboard of the lens edge
END_H = 16.0                      # endpiece height (front view)
FLAT_RISE = 3.0                   # 'flat' lower edge rise at the outer corner
SWEEP_RISE = 16.0                 # 'swept' lower edge rise at the outer corner
SWEEP_EXP = 2.5
NOSE_W = 34.0                     # nose cut-out width at the lens bottom
NOSE_H = 22.0                     # nose cut-out height
LENS_CORNER_R = 5.0
RIM_IN = 1.5                      # rim overlap onto the lens (front wall)
RIM_OUT = 2.0                     # rim wall outside the lens edge (≥ 1.6 after clearance)
HALF_RIM_Z = 26.0                 # half rim stops at this height
FRAME_FILLET = 1.0

# Arm ↔ frame snap/press joint (peg on arm, socket in frame hinge block)
ARM_T = 4.0                       # arm thickness (x)
ARM_H0 = 10.0                     # arm height at the hinge
ARM_H1 = 7.0                      # arm height before the strap-anchor flare
ARM_L = 88.0                      # hinge face → strap anchor end (short strap arm)
ARM_SPLAY_STRAIGHT_DEG = 4.0
ARM_WRAP_SPLAY_DEG = 9.0          # wrap arm: splay, then curve inward
ARM_WRAP_IN_DEG = 15.0            # total inward turn of the wrap arm
ARM_WRAP_S = (40.0, 65.0)         # arc-length window of the inward turn
ARM_Z_BELOW_TOP = 8.0             # arm axis below the endpiece top (zt at hinge)
HINGE_X = 71.0                    # arm centre-plane x at the hinge
HINGE_BLOCK_W = 6.0               # block x-width (peg socket walls ≥ 1.6)
HINGE_BLOCK_H = 10.0
HINGE_BLOCK_REAR = 6.5            # block extends this far behind the shell rear surface
PEG_W, PEG_H, PEG_L = 2.4, 6.0, 7.0   # arm peg (x, z, y)
FDM_CLEARANCE = 0.30              # press-fit clearance (total per mating pair)

# Strap anchor (20–25 mm elastic strap)
STRAP_W_MAX = 25.0
STRAP_SLOT_H = STRAP_W_MAX + 1.0
STRAP_SLOT_W = 3.5
LOOP_WALL = 2.5
FLARE_L = 15.0

# Colour-pop tip sleeve (optional separate part)
SLEEVE_L = 12.0
SLEEVE_WALL = 1.6

# Rx insert (clip-in carrier behind the shield)
PUPIL_Z = 30.0
RX_RING_W, RX_RING_H = 48.0, 34.0     # outer ellipse
RX_RING_WALL = 2.0
RX_DEPTH = 3.0
RX_GAP = 1.0                      # min gap to the frame rear lip
RX_BRIDGE_DZ = (-2.0, 3.0)        # bridge z band around PUPIL_Z
RX_POST_W, RX_POST_T = 4.0, 2.0
BOSS_W, BOSS_D = 10.0, 6.0        # brow clip boss on the frame rear
BOSS_WALL = 1.7
BOSS_POCKET_DEPTH = 5.0

# Nose pad (one piece, pegs into the Rx bridge)
NOSE_PAD_INSET = 2.5
NOSE_PAD_BAND = 3.0
NOSE_PAD_DEPTH = 8.0
NOSE_PAD_PEG = (3.0, 2.4, 6.0)    # x, y, z

# Sensor pod (dummy, smart-ready)
POD_L, POD_T, POD_H = 26.0, 8.0, 13.0
POD_FILLET = 1.5            # flat end face 5 × 10 mm hosts the 3.2 × 8.9 USB-C shape
POD_PEG_D = 3.0
USBC_W, USBC_H, USBC_DEPTH = 8.9, 3.2, 2.0
POD_TEMPLE_S = 22.0               # pod centre along the arm (temple_integrated)
POD_STRAP_BACK = 16.0             # pod centre this far ahead of the flare (strap_integrated)

# FDM print rules
FDM_MIN_WALL = 1.6
FDM_MIN_FEATURE = 0.8
FDM_BEDS = ((220.0, 220.0), (180.0, 180.0))
FDM_MAX_Z = 60.0
PLA_DENSITY_G_CM3 = 1.24

# ══ Rev-0.2 "Rondo-Soft" — rounded-profile variant (soft.py) ═══════════════
# Unvalidated display prototype — NOT eye protection. Rounded, low-profile edges designed with
# contact sports in mind; impact testing is next. Built from rounded profiles (exact rounded-corner
# distance fields + marching cubes), so the radii below hold by construction (no post-hoc fillets).
SOFT_BASE = 5                     # 5-base: wrap at pupils 17.3° (in 15–18° target); 6-base was 20.9°
SOFT_R_FRONT_OUT = 2.0            # outer perimeter, front edge (brow top / sides / lower rim)
SOFT_R_REAR_OUT = 1.5             # outer perimeter, rear (face-side) edge
SOFT_R_FRONT_AP = 1.5             # aperture lip, front edge (frame → lens step)
SOFT_R_REAR_AP = 1.5              # aperture, rear edge (lip bottom behind the lens top)
SOFT_R_RABBET = 1.5               # rear-open rabbet leg / lip-end edges (rounded intersection)
SOFT_RIM_OUT = 3.3                # rim outside the lens edge: rear leg 3.0 after clearance = 2 × 1.5 rear radius
SOFT_TEMPLE_CLOSE = 8.0           # closing radius that removes the brow↔temple notch (front view, upper zone)
SOFT_TEMPLE_CLOSE_ZMIN = 26.0     # big closing only above this z (keeps the nose arch shape)
SOFT_OUTLINE_OPEN = 2.0           # in-plane convex corner radius of the front outline
SOFT_BLEND_K = 5.0                # smooth-union radius frame ↔ arm root (flowing temple, no block)
SOFT_BOSS_R = 1.5                 # Rx clip boss corner radius
SOFT_BOSS_BLEND_K = 2.0
# Arms: one piece with the frame (no hinge block / peg joint), D-section plate, tapering
SOFT_ARM_X_IN = 69.0              # head-side face at the root (same 138 mm inner width as Rev-0.1)
SOFT_ARM_Y0 = 30.0                # s = 0 station (≈ frame rear surface at the temple)
SOFT_ARM_SPLAY_DEG = 4.0          # straight anchor arm, as Rondo
SOFT_ARM_T0, SOFT_ARM_T1 = 4.6, 3.6     # thickness (x) root → paddle; T1 ≥ R_OUT + R_IN
SOFT_ARM_TAPER_L = 60.0           # thickness/height taper length
SOFT_ARM_H0, SOFT_ARM_H1 = 10.0, 7.0    # side-view height root → rear
SOFT_ARM_R_OUT, SOFT_ARM_R_IN = 2.0, 1.5   # outer-face / head-face edge radii
SOFT_ARM_L = 88.0                 # s = 0 → paddle end (Rondo ARM_L)
# Strap paddle (flush, low profile): the strap slot is cut through the flat arm end, nothing stands proud
SOFT_PAD_L = 20.0                 # paddle length (s)
SOFT_PAD_HH = 16.0                # paddle half height: slot half 13 + 3 mm wall
SOFT_PAD_R = 6.0                  # paddle corner radius (side view)
SOFT_PAD_CLOSE = 10.0             # flare radius arm → paddle (side view)
SOFT_LOOP_WALL = 3.0              # wall behind the strap slot
# Colour-pop tip = the paddle, joined by an in-plane puzzle (dovetail-knob) joint: full-thickness
# walls (no sleeve), resists strap pull along the arm; drop of CA optional
SOFT_JOINT_S = 71.0               # seam station
SOFT_KNOB_R = 3.0
SOFT_KNOB_C = 4.5                 # knob centre ahead of the seam
SOFT_NECK_W = 3.6
SOFT_JOINT_CLEAR = 0.15           # per side (FDM puzzle fit)
SOFT_VOXEL = 0.2                  # marching-cubes grid (mm)
SOFT_VERTEX_MM = 13.0             # design vertex distance (mid of VERTEX_MM) for the forward-projection gate
SOFT_STRAP_PROTRUSION_MAX = 4.0

# ── Derived ───────────────────────────────────────────────────────────────
PC_COLD_CURVE_GUIDELINE_FACTOR = 100  # supplier rule of thumb: R_min ≈ 100 × t
PC_YIELD_STRAIN = 0.06
PACKED_SHOT_DENSITY_G_CM3 = 4.8


def radius(base: float = BASE_CURVE) -> float:
    return 530.0 / base


def half_angle_rad(base: float = BASE_CURVE) -> float:
    return math.asin((SHIELD_WIDTH_PROJECTED / 2) / radius(base))


def arc_length(base: float = BASE_CURVE) -> float:
    return 2 * radius(base) * half_angle_rad(base)


def sagitta(base: float = BASE_CURVE) -> float:
    r = radius(base)
    return r - math.sqrt(r * r - (SHIELD_WIDTH_PROJECTED / 2) ** 2)


def wrap_at_pupil_deg(base: float = BASE_CURVE) -> float:
    return math.degrees(math.asin((PD_MM / 2) / radius(base)))


def lens_strain(base: float = BASE_CURVE, t: float = LENS_THICKNESS) -> float:
    return t / (2 * radius(base))


def ballast_cavity_cm3_per_temple() -> float:
    return BALLAST_G_TOTAL / 2 / PACKED_SHOT_DENSITY_G_CM3


def report() -> list[tuple[str, str, bool | None]]:
    lo, hi = FACE_FORM_TARGET_DEG
    wrap = wrap_at_pupil_deg()
    r_min_guideline = PC_COLD_CURVE_GUIDELINE_FACTOR * LENS_THICKNESS
    eps = lens_strain()
    rows: list[tuple[str, str, bool | None]] = [
        ("radius R (530/base)", f"{radius():.1f} mm", None),
        ("shield sagitta (depth of curve)", f"{sagitta():.1f} mm", None),
        ("lens flat-pattern width (arc)", f"{arc_length():.1f} mm", None),
        ("lens flat-pattern width incl. lip", f"{arc_length() + 2 * LENS_LIP_ENGAGEMENT:.1f} mm", None),
        ("face-form wrap at pupils", f"{wrap:.1f}° (target {lo:.0f}–{hi:.0f}°)", lo <= wrap <= hi),
        ("lens outer-fibre strain t/2R", f"{eps * 100:.2f} % (PC yield ≈ {PC_YIELD_STRAIN * 100:.0f} %)", eps < PC_YIELD_STRAIN),
        ("cold-curve guideline R ≥ 100·t", f"R {radius():.1f} vs {r_min_guideline:.0f} mm", radius() >= r_min_guideline),
        ("ballast cavity per temple (packed shot)", f"{ballast_cavity_cm3_per_temple():.2f} cm³", None),
        ("clearance in band", f"{ASSEMBLY_CLEARANCE} mm", ASSEMBLY_CLEARANCE_BAND[0] <= ASSEMBLY_CLEARANCE <= ASSEMBLY_CLEARANCE_BAND[1]),
    ]
    for b in (4, 5, 6):
        rows.append((f"  alt base {b}: R / wrap / strain",
                     f"{radius(b):.1f} mm / {wrap_at_pupil_deg(b):.1f}° / {lens_strain(b) * 100:.2f} %", None))
    # FDM display-range design-intent walls (analytic; build.py also samples meshes)
    rows.append(("FDM lens sheet strain (6-base)", f"{lens_strain(6, LENS_SHEET_T) * 100:.2f} %", None))
    rows.append(("FDM rear lip / rim outer wall", f"{LIP_T} / {RIM_OUT - SLOT_CLEARANCE_INPLANE:.2f} mm",
                 LIP_T >= FDM_MIN_WALL and RIM_OUT - SLOT_CLEARANCE_INPLANE >= FDM_MIN_WALL))
    sock_wall_x = (HINGE_BLOCK_W - PEG_W - FDM_CLEARANCE) / 2
    sock_wall_z = (HINGE_BLOCK_H - PEG_H - FDM_CLEARANCE) / 2
    rows.append(("FDM hinge socket walls x / z", f"{sock_wall_x:.2f} / {sock_wall_z:.2f} mm",
                 min(sock_wall_x, sock_wall_z) >= FDM_MIN_WALL))
    rows.append(("FDM arm / peg / brow min", f"{ARM_T} / {PEG_W} / {min(BROW_T_OPTIONS)} mm",
                 min(ARM_T, PEG_W, min(BROW_T_OPTIONS)) >= FDM_MIN_WALL))
    rows.append(("strap slot (20–25 mm strap)", f"{STRAP_SLOT_H} × {STRAP_SLOT_W} mm", STRAP_SLOT_H > STRAP_W_MAX))
    return rows


if __name__ == "__main__":
    for name, value, ok in report():
        flag = "     " if ok is None else (" OK  " if ok else " !!  ")
        print(f"{flag}{name:<42} {value}")
