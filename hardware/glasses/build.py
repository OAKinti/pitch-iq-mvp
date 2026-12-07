"""PitchIQ Frames — parametric design-range generator (DD-H1, Rev-0.1, FDM display prototype).

Unvalidated display prototype — NOT eye protection.

Run (from repo root):
  uv run --python 3.12 --with build123d --with trimesh --with matplotlib --with numpy \
      --with shapely --with rtree python hardware/glasses/build.py --variant Strike
  ... python hardware/glasses/build.py --all

API: build_variant(spec) -> dict[name, Part]; VARIANTS: dict[str, VariantSpec].
All dimensions come from params.py. Geometry method: front-view outlines (shapely, robust 2D
offsets/booleans) are extruded along Y and intersected with cylindrical shells of R = 530/base,
i.e. the outline is projected onto the shield cylinder (rulebook §3.3).
"""
from __future__ import annotations

import argparse
import json
import math
import sys
import time
from dataclasses import asdict, dataclass
from pathlib import Path

import numpy as np
import shapely
from shapely import affinity
from shapely.geometry import Polygon, box as sbox
from shapely.ops import unary_union

from build123d import (Axis, Box, Compound, Cylinder, Face, Location, Part, Plane, Pos, Rot,
                       Solid, Vector, Wire, export_step, export_stl, fillet, Align)

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import params as P  # noqa: E402

HALF_CHORD = P.SHIELD_WIDTH_PROJECTED / 2
X_END = HALF_CHORD + P.END_OUT
EXPORTS = HERE / "exports" / "range"
RENDERS = HERE / "renders" / "range"


# ─────────────────────────────── variants ────────────────────────────────
@dataclass(frozen=True)
class VariantSpec:
    name: str
    rim: str
    brow_t: float
    base: int
    lower: str
    arm: str
    pod: str
    colorway: str
    color_tip: bool
    character: str
    soft: bool = False          # Rev-0.2 rounded-profile generator (soft.py)

    def __post_init__(self):
        assert self.rim in P.RIM_OPTIONS and self.brow_t in P.BROW_T_OPTIONS
        assert self.base in P.BASE_OPTIONS and self.lower in P.LOWER_EDGE_OPTIONS
        assert self.arm in P.ARM_OPTIONS and self.pod in P.POD_OPTIONS
        assert self.colorway in P.COLORWAYS


V = VariantSpec
VARIANTS: dict[str, VariantSpec] = {v.name: v for v in [
    V("Strike", "rimless_look", 2.0, 6, "swept", "straight_anchor", "none", "black_lime", False,
      "The default: rimless-look shield, thin brow, aggressive swept lower edge."),
    V("Captain", "full_thin_rim", 2.5, 6, "flat", "straight_anchor", "temple_integrated", "black_cyan", False,
      "Full thin rim, heavier brow, temple sensor pod — the 'smart' flagship read."),
    V("Engine", "half_rim", 2.5, 6, "swept", "wrap_anchor", "strap_integrated", "black_lime", True,
      "Half rim + wrap arms, lime colour-pop tips, pod at the strap anchor."),
    V("Pivot", "rimless_look", 1.6, 5, "flat", "wrap_anchor", "none", "white", False,
      "Lightest read: 1.6 brow, flatter 5-base, white."),
    V("Volley", "half_rim", 2.0, 5, "swept", "straight_anchor", "temple_integrated", "black_lime", True,
      "5-base half rim, swept edge, temple pod and lime tips."),
    V("Nutmeg", "rimless_look", 1.6, 6, "swept", "wrap_anchor", "none", "black_cyan", True,
      "Thinnest 6-base wrap with cyan tips — the stealth pick."),
    V("Overlap", "full_thin_rim", 2.0, 5, "swept", "wrap_anchor", "strap_integrated", "matte_black", False,
      "All-black full rim, 5-base, pod hidden at the strap."),
    V("Libero", "half_rim", 1.6, 6, "flat", "straight_anchor", "none", "white", False,
      "Clean white half rim, flat lower edge, no pod."),
    V("Rondo", "full_thin_rim", 1.6, 6, "swept", "straight_anchor", "none", "white", True,
      "Thin full rim in white with colour-pop tips."),
    V("Panenka", "rimless_look", 2.5, 5, "swept", "straight_anchor", "strap_integrated", "matte_black", True,
      "Rimless-look with the heavy 2.5 brow; matte black, strap pod."),
    V("Tiki", "half_rim", 2.0, 6, "flat", "wrap_anchor", "temple_integrated", "black_cyan", False,
      "Half rim, wrap arms, cyan temple pod."),
    V("Gaffer", "full_thin_rim", 2.5, 6, "flat", "wrap_anchor", "none", "matte_black", True,
      "Most structured: full rim, 2.5 brow, wrap arms, black tips."),
    # Rev-0.2: owner pick Rondo, softened (no sharp external edges, flowing one-piece arms, flush strap paddle)
    V("Rondo-Soft", "full_thin_rim", 1.6, P.SOFT_BASE, "swept", "straight_anchor", "none", "white_lime", True,
      "Rondo, softened: every external edge rounded (R >= 1.5, brow/arm faces R 2), one-piece flowing arms, "
      "flush strap paddle, lime colour-pop tips, 5-base.", soft=True),
]}


# ─────────────────────────────── geometry helpers ────────────────────────
class Geo:
    """Radii / helpers for one base curve + brow thickness."""

    def __init__(self, spec: VariantSpec):
        self.s = spec
        self.R = P.radius(spec.base)                       # lens mid-surface radius
        self.Rc = self.R                                   # cylinder centre at (0, Rc), front point y=0
        t = P.LENS_SHEET_T
        self.r_lens = (self.R - t / 2, self.R + t / 2)
        self.r_slot = (self.R - t / 2 - P.SLOT_CLEARANCE_RADIAL, self.R + t / 2 + P.SLOT_CLEARANCE_RADIAL)
        self.r_front = self.r_slot[1] + spec.brow_t
        self.r_lip_in = self.r_slot[0] - P.LIP_T
        self.z_lo, self.z_hi = -40.0, 100.0

    def y_at(self, r, x):
        return self.Rc - math.sqrt(r * r - x * x)

    def shell(self, r_in, r_out):
        h = self.z_hi - self.z_lo
        c_out = Pos(0, self.Rc, self.z_lo) * Cylinder(r_out, h, align=(Align.CENTER, Align.CENTER, Align.MIN))
        if r_in <= 0:
            return c_out
        c_in = Pos(0, self.Rc, self.z_lo - 1) * Cylinder(r_in, h + 2, align=(Align.CENTER, Align.CENTER, Align.MIN))
        return c_out - c_in

    def project(self, poly, r_in, r_out):
        """Front-view polygon (x,z) projected along Y onto the shell r_in..r_out."""
        return extrude_xz(poly, -30.0, self.Rc - 0.5) & self.shell(r_in, r_out)


def _wire(pts):
    return Wire.make_polygon([Vector(*p) for p in pts], close=True)


def _poly_faces(geom, mapper):
    geom = shapely.make_valid(geom)
    polys = [g for g in getattr(geom, "geoms", [geom]) if isinstance(g, Polygon) and g.area > 1e-3]
    faces = []
    for g in polys:
        # no per-polygon simplify: shared boundaries must stay bit-identical between cut tools,
        # otherwise OCC leaves zero-area sliver faces (seen on full-rim frames in Rev-0.1 debug)
        if g.is_empty:
            continue
        for gg in getattr(g, "geoms", [g]):
            outer = _wire([mapper(x, y) for x, y in list(gg.exterior.coords)[:-1]])
            inners = [_wire([mapper(x, y) for x, y in list(i.coords)[:-1]]) for i in gg.interiors]
            faces.append(Face(outer, inners) if inners else Face(outer))
    return faces


def _extrude(geom, mapper, vec):
    solids = [Solid.extrude(f, vec) for f in _poly_faces(geom, mapper)]
    if not solids:
        raise ValueError("empty extrusion")
    out = solids[0]
    for s in solids[1:]:
        out = out + s
    return out


def extrude_xz(poly, y0, y1):
    return _extrude(poly, lambda x, z: (x, y0, z), (0, y1 - y0, 0))


def extrude_yz(poly, x0, x1):
    return _extrude(poly, lambda y, z: (x0, y, z), (x1 - x0, 0, 0))


def extrude_xy(poly, z0, z1):
    return _extrude(poly, lambda x, y: (x, y, z0), (0, 0, z1 - z0))


def smooth(g, r_open=P.FRAME_FILLET, r_close=2.0):
    g = g.buffer(r_close, quad_segs=6).buffer(-r_close, quad_segs=6)
    return g.buffer(-r_open, quad_segs=6).buffer(r_open, quad_segs=6)


def single(shape):
    """Return the largest solid (guards against boolean slivers)."""
    sols = shape.solids()
    if len(sols) == 1:
        return sols[0]
    sols = sorted(sols, key=lambda s: s.volume, reverse=True)
    return sols[0]


# ─────────────────────────────── front-view outline ──────────────────────
def z_top(x):
    ax = abs(x)
    if ax <= P.TOP_FLAT_HALF:
        return P.SHIELD_HEIGHT
    u = (ax - P.TOP_FLAT_HALF) / (X_END - P.TOP_FLAT_HALF)
    return P.SHIELD_HEIGHT - P.TOP_DROP * u * u


def z_bot(x, lower):
    ax = abs(x)
    if lower == "flat":
        zb = P.FLAT_RISE * (ax / HALF_CHORD) ** 4
    else:
        zb = P.SWEEP_RISE * (ax / HALF_CHORD) ** P.SWEEP_EXP
    if ax < P.NOSE_W / 2:
        zb = max(zb, P.NOSE_H * math.cos(math.pi * x / P.NOSE_W) ** 2)
    return zb


def outlines(spec):
    xs = np.linspace(-HALF_CHORD, HALF_CHORD, 241)
    xs_f = np.linspace(-X_END, X_END, 241)
    lens_top = [(x, z_top(x) - P.BROW_H + P.GROOVE_DEPTH) for x in xs]
    lens_bot = [(x, z_bot(x, spec.lower)) for x in xs[::-1]]
    lens = Polygon(lens_top + lens_bot).buffer(0)
    lens = lens.buffer(-P.LENS_CORNER_R, quad_segs=8).buffer(P.LENS_CORNER_R, quad_segs=8)
    brow = Polygon([(x, z_top(x)) for x in xs_f] + [(x, z_top(x) - P.BROW_H) for x in xs_f[::-1]])
    ends = []
    for sgn in (1, -1):
        xe = np.linspace(HALF_CHORD - P.END_W, X_END, 30)
        pts = [(sgn * x, z_top(x)) for x in xe] + [(sgn * x, z_top(x) - P.END_H) for x in xe[::-1]]
        ends.append(Polygon(pts).buffer(0))
    closed = smooth(unary_union([brow] + ends))
    frame = closed
    if spec.rim != "rimless_look":
        band = lens.buffer(P.RIM_OUT, quad_segs=8).difference(lens.buffer(-P.RIM_IN, quad_segs=8))
        if spec.rim == "half_rim":
            band = band.intersection(sbox(-200, P.HALF_RIM_Z, 200, 200))
        frame = smooth(unary_union([closed, band]))
    notch = Polygon([(x, z_bot(x, "flat") if abs(x) < P.NOSE_W / 2 else 0.0)
                     for x in np.linspace(-P.NOSE_W / 2, P.NOSE_W / 2, 61)] + [(P.NOSE_W / 2, -5), (-P.NOSE_W / 2, -5)])
    simp = lambda g: shapely.make_valid(g.simplify(0.02, preserve_topology=True))
    lens = simp(lens)
    l_open = simp(lens.buffer(P.SLOT_CLEARANCE_INPLANE, quad_segs=8))
    closed = simp(closed)
    # derived regions reuse the exact vertices of l_open / closed (no further simplify downstream)
    rab = l_open.difference(closed)
    return dict(lens=lens, l_open=l_open, rab=rab, closed=closed, frame=simp(frame), notch=notch.buffer(0))


# ─────────────────────────────── arms ────────────────────────────────────
def arm_centerline(spec, n=120):
    """Right-arm centreline (x, y) from the hinge face, plus heading (rad, + = outward)."""
    L = P.ARM_L + 6
    s = np.linspace(0, L, n)
    if spec.arm == "straight_anchor":
        phi = np.full_like(s, math.radians(P.ARM_SPLAY_STRAIGHT_DEG))
    else:
        a, b = P.ARM_WRAP_S
        t = np.clip((s - a) / (b - a), 0, 1)
        t = t * t * (3 - 2 * t)
        phi = np.radians(P.ARM_WRAP_SPLAY_DEG - P.ARM_WRAP_IN_DEG * t)
    ds = np.diff(s, prepend=0)
    x = P.HINGE_X + np.cumsum(np.sin(phi) * ds)
    y = np.cumsum(np.cos(phi) * ds)
    return x, y, phi


def plan_band(xc, yc, phi, half_t, y0):
    nx, ny = np.cos(phi), -np.sin(phi)
    left = list(zip(xc - nx * half_t, y0 + yc - ny * half_t))
    right = list(zip(xc + nx * half_t, y0 + yc + ny * half_t))
    # extend forward a little so the side-profile defines the front face
    pre = [(xc[0] - half_t, y0 - 5), (xc[0] + half_t, y0 - 5)]
    return Polygon([pre[0]] + left + right[::-1] + [pre[1]]).buffer(0)


def side_profile(y_af, z_arm, body_only=False):
    """Side (y,z) profile: tapered arm + flared strap-anchor loop (with slot)."""
    y_end = y_af + P.ARM_L
    y_ls = y_end - (P.STRAP_SLOT_W + 2 * P.LOOP_WALL)
    y_fl = y_ls - P.FLARE_L
    hl = (P.STRAP_SLOT_H + 2 * P.LOOP_WALL) / 2
    if body_only:
        top = [(y_af, z_arm + P.ARM_H0 / 2), (y_fl, z_arm + P.ARM_H1 / 2)]
    else:
        top = [(y_af, z_arm + P.ARM_H0 / 2), (y_fl, z_arm + P.ARM_H1 / 2),
               (y_ls - 2, z_arm + hl), (y_end, z_arm + hl)]
    bot = [(y, 2 * z_arm - z) for y, z in top[::-1]]
    prof = Polygon(top + bot).buffer(0)
    if not body_only:
        prof = prof.buffer(-2.0, quad_segs=6).buffer(2.0, quad_segs=6)
        prof = prof.buffer(3.0, quad_segs=6).buffer(-3.0, quad_segs=6)
        prof = Polygon(prof.exterior)  # drop any tiny holes
        slot = sbox(y_ls + P.LOOP_WALL, z_arm - P.STRAP_SLOT_H / 2, y_ls + P.LOOP_WALL + P.STRAP_SLOT_W,
                    z_arm + P.STRAP_SLOT_H / 2)
        slot = slot.buffer(-1.2, quad_segs=6).buffer(1.2, quad_segs=6)
        prof = prof.difference(slot)
    else:
        # square front, square rear end (fits inside the tip sleeve)
        prof = prof.intersection(sbox(y_af, -999, y_fl, 999))
    return prof, dict(y_end=y_end, y_ls=y_ls, y_fl=y_fl)


def hinge_frame_coords(g, spec):
    zt_h = z_top(P.HINGE_X)
    z_arm = zt_h - P.ARM_Z_BELOW_TOP
    x_out = P.HINGE_X + P.HINGE_BLOCK_W / 2
    y_rear = g.y_at(g.r_lip_in, min(x_out, g.r_lip_in - 1)) + P.HINGE_BLOCK_REAR
    return z_arm, y_rear


def build_arm_r(g, spec, outs):
    """Right arm (+x side). Returns dict(arm, tip|None, hole_pt, meta)."""
    z_arm, y_block_rear = hinge_frame_coords(g, spec)
    y_af = y_block_rear + P.FDM_CLEARANCE
    xc, yc, phi = arm_centerline(spec)
    zr = (z_arm - 30, z_arm + 30)
    band = plan_band(xc, yc, phi, P.ARM_T / 2, y_af)
    prof_full, m = side_profile(y_af, z_arm)
    x_rng = (P.HINGE_X - 30, P.HINGE_X + 40)
    tip = None
    if spec.color_tip:
        prof_body, _ = side_profile(y_af, z_arm, body_only=True)
        arm = extrude_xy(band, *zr) & extrude_yz(prof_body, *x_rng)
        # tip = sleeve over the arm end + flared loop, thicker band
        y_s0 = m["y_fl"] - P.SLEEVE_L
        wall = P.FDM_CLEARANCE + P.SLEEVE_WALL
        sleeve_prof = sbox(y_s0, z_arm - P.ARM_H1 / 2 - wall - 0.6, m["y_fl"] + 1, z_arm + P.ARM_H1 / 2 + wall + 0.6)
        tip_prof = unary_union([prof_full.intersection(sbox(m["y_fl"], -999, 999, 999)), sleeve_prof])
        tip_prof = tip_prof.buffer(1.5, quad_segs=6).buffer(-1.5, quad_segs=6)
        slot = sbox(m["y_ls"] + P.LOOP_WALL, z_arm - P.STRAP_SLOT_H / 2, m["y_ls"] + P.LOOP_WALL + P.STRAP_SLOT_W,
                    z_arm + P.STRAP_SLOT_H / 2).buffer(-1.2, quad_segs=6).buffer(1.2, quad_segs=6)
        tip_prof = tip_prof.difference(slot)
        band_t = plan_band(xc, yc, phi, P.ARM_T / 2 + wall, y_af)
        tip = extrude_xy(band_t, *zr) & extrude_yz(tip_prof, *x_rng)
        cav_band = plan_band(xc, yc, phi, P.ARM_T / 2 + P.FDM_CLEARANCE, y_af)
        cav_prof = prof_body.buffer(P.FDM_CLEARANCE, join_style="mitre").intersection(
            sbox(y_af - 50, -999, m["y_fl"] + P.FDM_CLEARANCE, 999))
        tip = single(tip - (extrude_xy(cav_band, *zr) & extrude_yz(cav_prof, *x_rng)))
    else:
        arm = extrude_xy(band, *zr) & extrude_yz(prof_full, *x_rng)
    # peg into the frame hinge-block socket
    peg = Pos(P.HINGE_X, y_af - P.PEG_L / 2 + 0.5, z_arm) * Box(P.PEG_W, P.PEG_L + 1, P.PEG_H)
    arm = arm + peg
    # sensor-pod pin hole (both arms → pure mirror; pod mounts on the left)
    pod_frame = None
    if spec.pod != "none":
        s_pod = P.POD_TEMPLE_S if spec.pod == "temple_integrated" else (m["y_fl"] - y_af - (P.SLEEVE_L if spec.color_tip else 0) - P.POD_STRAP_BACK)
        i = int(np.argmin(np.abs(yc - s_pod)))
        c = Vector(xc[i], y_af + yc[i], z_arm)
        ph = float(phi[i])
        pod_frame = (c, ph)
        hole = Pos(c.X, c.Y, c.Z) * Rot(0, 0, -math.degrees(ph)) * Rot(0, 90, 0) * \
            Cylinder(P.POD_PEG_D / 2 + P.FDM_CLEARANCE, P.ARM_T + 4)
        arm = arm - hole
    return dict(arm=single(arm), tip=tip, pod_frame=pod_frame, z_arm=z_arm, y_af=y_af, meta=m)


def build_pod_r(pod_frame):
    c, ph = pod_frame
    # rounded "pebble" = side rounded-rect ∩ plan rounded-rect (no fillet corner patches: the OCC
    # mesher left open STL edges at 3-way fillet corners in Rev-0.1 debug)
    rr = lambda w, h, r: sbox(-w / 2, -h / 2, w / 2, h / 2).buffer(-r, quad_segs=8).buffer(r, quad_segs=8)
    body = extrude_yz(rr(P.POD_L, P.POD_H, 3.5), -P.POD_T / 2, P.POD_T / 2) &         extrude_xy(rr(P.POD_T, P.POD_L, P.POD_FILLET), -P.POD_H / 2, P.POD_H / 2)
    usb2d = sbox(-P.USBC_H / 2, -P.USBC_W / 2, P.USBC_H / 2, P.USBC_W / 2)   # 3.2 across (x), 8.9 tall (z)
    usb2d = usb2d.buffer(-1.4, quad_segs=6).buffer(1.4, quad_segs=6)
    usb = extrude_xz(usb2d, P.POD_L / 2 - P.USBC_DEPTH, P.POD_L / 2 + 1.0)
    body = body - usb
    peg_len = P.FDM_CLEARANCE + P.ARM_T - 0.4
    peg = Pos(-P.POD_T / 2 - peg_len / 2 + 0.5, 0, 0) * Rot(0, 90, 0) * Cylinder(P.POD_PEG_D / 2, peg_len + 1)
    pod = body + peg
    off = P.ARM_T / 2 + P.FDM_CLEARANCE + P.POD_T / 2
    loc = Pos(c.X, c.Y, c.Z) * Rot(0, 0, -math.degrees(ph)) * Pos(off, 0, 0)
    return single(loc * pod)


# ─────────────────────────────── frame ───────────────────────────────────
def build_frame(g, spec, o):
    base = g.project(o["frame"], g.r_lip_in, g.r_front)
    # hinge blocks (both sides) clipped to the front surface
    z_arm, y_rear = hinge_frame_coords(g, spec)
    x0, x1 = P.HINGE_X - P.HINGE_BLOCK_W / 2, P.HINGE_X + P.HINGE_BLOCK_W / 2
    y_front = g.y_at(g.r_front, x0) + 1.0
    front_cyl = Pos(0, g.Rc, g.z_lo) * Cylinder(g.r_front, g.z_hi - g.z_lo, align=(Align.CENTER, Align.CENTER, Align.MIN))
    for sgn in (1, -1):
        blk = Pos(sgn * P.HINGE_X, (y_front + y_rear) / 2, z_arm) * Box(P.HINGE_BLOCK_W, y_rear - y_front, P.HINGE_BLOCK_H)
        base = base + (blk & front_cyl)
    # Rx clip boss behind the brow centre
    y_br = g.y_at(g.r_lip_in, 0)
    zt0 = z_top(0)
    boss = Pos(0, y_br - 0.5 + (P.BOSS_D + 0.5) / 2, zt0 - P.BROW_H / 2 - 0.5) * Box(P.BOSS_W, P.BOSS_D + 0.5, P.BROW_H - 1)
    base = base + boss
    # lens slot (closed zone) and rear-open rabbet (rim zones)
    frame = base - g.project(o["l_open"], g.r_slot[0], g.r_slot[1])   # sequential cuts: a fused cut tool
    rab = o["rab"]                                                       # silently failed in OCC (Rev-0.1 debug)
    if not rab.is_empty and rab.area > 1:
        frame = frame - g.project(rab, g.r_lip_in - 1.0, g.r_slot[1])
    # sockets
    for sgn in (1, -1):
        sock = Pos(sgn * P.HINGE_X, y_rear - (P.PEG_L + P.FDM_CLEARANCE) / 2 + 0.01, z_arm) * Box(
            P.PEG_W + P.FDM_CLEARANCE, P.PEG_L + P.FDM_CLEARANCE, P.PEG_H + P.FDM_CLEARANCE)
        frame = frame - sock
    # boss pocket (opens downward)
    py0 = y_br + P.BOSS_WALL
    pocket = Pos(0, py0 + (P.RX_POST_T + P.FDM_CLEARANCE) / 2, zt0 - P.BROW_H - 0.5 + (P.BOSS_POCKET_DEPTH + 0.5) / 2) * Box(
        P.RX_POST_W + P.FDM_CLEARANCE, P.RX_POST_T + P.FDM_CLEARANCE, P.BOSS_POCKET_DEPTH + 0.5)
    frame = frame - pocket
    post_y = py0 + (P.RX_POST_T + P.FDM_CLEARANCE) / 2
    return single(frame), dict(z_arm=z_arm, y_rear=y_rear, post_y=post_y,
                               post_top=zt0 - P.BROW_H + P.BOSS_POCKET_DEPTH - P.FDM_CLEARANCE)


def build_lens(g, o):
    return single(g.project(o["lens"], *g.r_lens))


# ─────────────────────────────── Rx insert + nose pad ────────────────────
def build_rx(g, fm):
    a, b = P.RX_RING_W / 2, P.RX_RING_H / 2
    d = math.sqrt((g.r_lip_in - P.RX_GAP) ** 2 - a * a)
    th = math.asin((P.PD_MM / 2) / d)
    ell = lambda aa, bb: Polygon([(aa * math.cos(t), bb * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 73)[:-1]])
    ring2d = ell(a, b).difference(ell(a - P.RX_RING_WALL, b - P.RX_RING_WALL))
    ring = extrude_xz(ring2d, 0, P.RX_DEPTH)                      # local: u=x, z, depth +y (rearward)
    rings, inner_pts = [], []
    for sgn in (1, -1):
        loc = Pos(sgn * d * math.sin(th), g.Rc - d * math.cos(th), P.PUPIL_Z) * Rot(0, 0, sgn * math.degrees(th))
        rings.append(loc * ring)
        inner_pts.append(sgn * (d * math.sin(th) - a * math.cos(th)))
    x_in = abs(inner_pts[0])
    y_in = g.Rc - d * math.cos(th) - a * math.sin(th)
    z0, z1 = P.PUPIL_Z + P.RX_BRIDGE_DZ[0], P.PUPIL_Z + P.RX_BRIDGE_DZ[1]
    post_y = fm["post_y"]
    yb0 = min(y_in, post_y - P.RX_POST_T / 2) - 0.2
    yb1 = max(y_in + P.RX_DEPTH, post_y + P.RX_POST_T / 2)
    bridge = Pos(0, (yb0 + yb1) / 2, (z0 + z1) / 2) * Box(2 * (x_in + 1.5), yb1 - yb0, z1 - z0)
    post = Pos(0, post_y, (z0 + fm["post_top"]) / 2) * Box(P.RX_POST_W, P.RX_POST_T, fm["post_top"] - z0)
    px, py, pz = P.NOSE_PAD_PEG
    np_y = (yb0 + yb1) / 2
    peg = Pos(0, np_y, z0 - pz / 2 + 2.0) * Box(px, py, pz)
    rx = rings[0] + rings[1] + bridge + post + peg
    return single(rx), dict(bridge_z0=z0, np_y=np_y, peg_bot=z0 - pz + 2.0, bridge_y=(yb0, yb1))


def build_nose_pad(g, o, rm):
    n = o["notch"]
    band = n.buffer(-P.NOSE_PAD_INSET, quad_segs=8).difference(n.buffer(-P.NOSE_PAD_INSET - P.NOSE_PAD_BAND, quad_segs=8))
    band = band.intersection(sbox(-99, 2.0, 99, 99))
    top = sbox(-4.0, P.NOSE_H - 6.0, 4.0, rm["bridge_z0"] - P.FDM_CLEARANCE)
    shape = smooth(unary_union([band, top]), r_open=0.6, r_close=1.5)
    y_lip = g.y_at(g.r_lip_in, 0) + P.FDM_CLEARANCE + 0.3
    y0 = max(y_lip, rm["np_y"] - P.NOSE_PAD_DEPTH / 2)
    pad = extrude_xz(shape, y0, y0 + P.NOSE_PAD_DEPTH)
    px, py, pz = P.NOSE_PAD_PEG
    c = P.FDM_CLEARANCE
    ztop = rm["bridge_z0"] - c
    pocket = Pos(0, rm["np_y"], ztop - (ztop - rm["peg_bot"] + c) / 2 + 0.5) * Box(px + c, py + c, ztop - rm["peg_bot"] + c + 1.0)
    return single(pad - pocket)


# ─────────────────────────────── lens flat pattern ───────────────────────
def lens_flat_outline(g, o):
    r = g.R
    pts = [(r * math.asin(x / r), z) for x, z in list(o["lens"].exterior.coords)]
    return pts


def build_lens_flat(pts):
    poly = Polygon(pts)
    return extrude_xy(poly, 0, P.LENS_SHEET_T)


# ─────────────────────────────── variant build ───────────────────────────
def build_variant(spec: VariantSpec) -> dict[str, Part]:
    g = Geo(spec)
    o = outlines(spec)
    frame, fm = build_frame(g, spec, o)
    ar = build_arm_r(g, spec, o)
    parts: dict[str, Part] = {"frame": frame}
    parts["arm_r"] = ar["arm"]
    parts["arm_l"] = ar["arm"].mirror(Plane.YZ)
    if ar["tip"] is not None:
        parts["tip_r"] = ar["tip"]
        parts["tip_l"] = ar["tip"].mirror(Plane.YZ)
    rx, rm = build_rx(g, fm)
    parts["rx_insert"] = rx
    parts["nose_pad"] = build_nose_pad(g, o, rm)
    if spec.pod != "none":
        parts["sensor_pod"] = build_pod_r(ar["pod_frame"]).mirror(Plane.YZ)   # mounted on the left arm
    parts["lens"] = build_lens(g, o)
    flat_pts = lens_flat_outline(g, o)
    parts["lens_flat"] = build_lens_flat(flat_pts)
    for k, v in parts.items():
        v.label = k
    build_variant.last = dict(geo=g, outlines=o, lens_flat_pts=flat_pts, frame_meta=fm, arm_meta=ar)
    return parts


# print orientation (rotation applied before export of per-part STL)
def print_orient(name, shape):
    if name == "frame":
        s = shape.rotate(Axis.Y, 180)                      # brow down, cylinder axis vertical
    elif name in ("arm_r", "tip_r"):
        s = shape.rotate(Axis.Y, -90)                      # outer face down
    elif name in ("arm_l", "tip_l"):
        s = shape.rotate(Axis.Y, 90)
    elif name in ("rx_insert", "nose_pad"):
        s = shape.rotate(Axis.X, 90)                       # front face down
    elif name == "sensor_pod":
        s = shape.rotate(Axis.Y, -90)                      # outer face down, peg up
    else:
        s = shape
    bb = s.bounding_box()
    return s.moved(Location((-(bb.min.X + bb.max.X) / 2, -(bb.min.Y + bb.max.Y) / 2, -bb.min.Z)))


PRINT_NOTES = {
    "frame": "brow-down (front view upright, cylinder axis = Z); tree supports under hinge blocks/endpiece undersides and any rim arch",
    "arm_r": "lying on outer face; flat arms need no supports; wrap arms: tree supports under the lifted tip",
    "arm_l": "mirror of arm_r",
    "tip_r": "lying on side; sleeve cavity bridges ≤ 5 mm",
    "tip_l": "mirror of tip_r",
    "rx_insert": "front face down; tree supports under ring outer ends + post",
    "nose_pad": "front face down; no supports",
    "sensor_pod": "outer face down, pin up; no supports",
}


# ─────────────────────────────── gates ───────────────────────────────────
def mesh_of(shape, tol=0.05):
    import trimesh
    verts, tris = shape.tessellate(tol, 0.2)
    v = np.array([[p.X, p.Y, p.Z] for p in verts])
    return trimesh.Trimesh(v, np.array(tris), process=True)


def wall_samples(mesh, n=1500, seed=0):
    """Shape-diameter style thickness: ray from surface point along -normal to next hit."""
    import trimesh
    pts, fi = trimesh.sample.sample_surface_even(mesh, n, seed=seed)
    nrm = mesh.face_normals[fi]
    origins = pts - nrm * 1e-3
    loc, idx_ray, _ = mesh.ray.intersects_location(origins, -nrm, multiple_hits=False)
    if len(idx_ray) == 0:
        return None
    d = np.linalg.norm(loc - origins[idx_ray], axis=1)
    d = d[d > 1e-3]
    return dict(n=int(len(d)), min=float(d.min()), p1=float(np.percentile(d, 1)), p5=float(np.percentile(d, 5)),
                median=float(np.median(d)), frac_below_min_wall=float((d < P.FDM_MIN_WALL - 0.05).mean()))


def run_gates(spec, parts):
    g = build_variant.last["geo"]
    res = {"variant": spec.name, "parts": {}, "interference_mm3": {}, "wrap": {}}
    for name, shp in parts.items():
        if name == "lens_flat":
            pass
        bb = shp.bounding_box()
        po = print_orient(name, shp)
        pbb = po.bounding_box()
        m = mesh_of(shp)
        row = dict(
            is_valid=bool(shp.is_valid if not callable(shp.is_valid) else shp.is_valid()),
            n_solids=len(shp.solids()),
            volume_mm3=round(shp.volume, 1),
            mesh_watertight=bool(m.is_watertight),
            mesh_winding_consistent=bool(m.is_winding_consistent),
            bbox_assembly=[round(bb.size.X, 1), round(bb.size.Y, 1), round(bb.size.Z, 1)],
            bbox_print=[round(pbb.size.X, 1), round(pbb.size.Y, 1), round(pbb.size.Z, 1)],
        )
        if name not in ("lens", "lens_flat"):
            fx, fy, fz = row["bbox_print"]
            row["fits_220"] = fx <= 220 and fy <= 220
            row["fits_180"] = fx <= 180 and fy <= 180
            row["z_le_60"] = fz <= P.FDM_MAX_Z
            row["wall_sample"] = wall_samples(m)
            row["print_note"] = PRINT_NOTES.get(name, "")
        res["parts"][name] = row
    # pairwise interference across assembled parts
    names = [k for k in parts if k != "lens_flat"]
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            A, B = parts[a], parts[b]
            ba, bbb = A.bounding_box(), B.bounding_box()
            if (ba.max.X < bbb.min.X or bbb.max.X < ba.min.X or ba.max.Y < bbb.min.Y or bbb.max.Y < ba.min.Y
                    or ba.max.Z < bbb.min.Z or bbb.max.Z < ba.min.Z):
                continue
            inter = A & B
            vol = sum(s.volume for s in inter.solids()) if inter is not None else 0.0
            res["interference_mm3"][f"{a}~{b}"] = round(vol, 4)
    res["wrap"] = dict(base=spec.base, R_mm=round(g.R, 1), wrap_at_pupils_deg=round(P.wrap_at_pupil_deg(spec.base), 1),
                       target=P.FACE_FORM_TARGET_DEG,
                       in_target=P.FACE_FORM_TARGET_DEG[0] <= P.wrap_at_pupil_deg(spec.base) <= P.FACE_FORM_TARGET_DEG[1],
                       lens_sheet_strain_pct=round(P.lens_strain(spec.base, P.LENS_SHEET_T) * 100, 2),
                       lens_flat_width_mm=round(max(p[0] for p in build_variant.last["lens_flat_pts"]) -
                                                min(p[0] for p in build_variant.last["lens_flat_pts"]), 1))
    res["design_walls_mm"] = dict(brow_front=spec.brow_t, rear_lip=P.LIP_T, rim_outer=round(P.RIM_OUT - P.SLOT_CLEARANCE_INPLANE, 2),
                                  arm=P.ARM_T, peg=P.PEG_W, socket_x=(P.HINGE_BLOCK_W - P.PEG_W - P.FDM_CLEARANCE) / 2,
                                  socket_z=(P.HINGE_BLOCK_H - P.PEG_H - P.FDM_CLEARANCE) / 2,
                                  rx_ring=P.RX_RING_WALL, sleeve=P.SLEEVE_WALL if spec.color_tip else None)
    ok_parts = all(r["is_valid"] and r["n_solids"] == 1 and r["volume_mm3"] > 0 and r["mesh_watertight"]
                   for r in res["parts"].values())
    ok_bed = all(r.get("fits_220", True) and r.get("z_le_60", True) for r in res["parts"].values())
    ok_int = all(v < 1e-3 for v in res["interference_mm3"].values())
    arm_frame = {k: v for k, v in res["interference_mm3"].items() if "frame" in k and "arm" in k}
    res["summary"] = dict(valid_manifold_positive=ok_parts, bed220_z60=ok_bed, interference_zero=ok_int,
                          arm_frame_interference=arm_frame)
    return res


# ─────────────────────────────── export ──────────────────────────────────
def write_dxf(pts, path):
    lines = ["0", "SECTION", "2", "HEADER", "9", "$INSUNITS", "70", "4", "0", "ENDSEC",
             "0", "SECTION", "2", "ENTITIES", "0", "LWPOLYLINE", "8", "LENS_OUTLINE", "90", str(len(pts) - 1), "70", "1"]
    for x, y in pts[:-1]:
        lines += ["10", f"{x:.4f}", "20", f"{y:.4f}"]
    lines += ["0", "ENDSEC", "0", "EOF"]
    Path(path).write_text("\n".join(lines) + "\n")


def export_variant(spec, parts, out_dir: Path):
    out_dir.mkdir(parents=True, exist_ok=True)
    asm_parts = [v for k, v in parts.items() if k != "lens_flat"]
    asm = Compound(children=asm_parts)
    asm.label = f"PitchIQ_{spec.name}"
    export_step(asm, out_dir / "assembly.step")
    for name, shp in parts.items():
        if name in ("lens",):
            continue
        export_stl(print_orient(name, shp), out_dir / f"{name}.stl", tolerance=0.01, angular_tolerance=0.1)
    write_dxf(build_variant.last["lens_flat_pts"], out_dir / "lens_flat.dxf")
    # assembly-position meshes for rendering
    import trimesh
    rd = out_dir / "_render_meshes"
    rd.mkdir(exist_ok=True)
    for name, shp in parts.items():
        if name == "lens_flat":
            continue
        mesh_of(shp, tol=0.08).export(rd / f"{name}.stl")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--variant", action="append")
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--no-gates", action="store_true")
    a = ap.parse_args()
    names = list(VARIANTS) if a.all else (a.variant or ["Strike"])
    failed = []
    for nm in names:
        spec = VARIANTS[nm]
        t0 = time.time()
        print(f"== {nm}: building", flush=True)
        if spec.soft:                      # Rev-0.2 rounded-profile path (meshes, not BRep fillets)
            import soft
            out = EXPORTS / nm
            res = soft.run(spec, out, gates=not a.no_gates)
            if res is not None:
                res["spec"] = asdict(spec)
                (out / "gates.json").write_text(json.dumps(res, indent=1, default=str))
                print("   gates:", json.dumps(res["summary"]), flush=True)
                print("   soft:", json.dumps(res["soft"], default=str), flush=True)
                s = res["summary"]
                if not (s["valid_manifold_positive"] and s["bed220_z60"] and s["interference_zero"]
                        and s["strap_protrusion_ok"]):
                    failed.append(nm)
            print(f"   done {time.time() - t0:.1f}s", flush=True)
            continue
        parts = build_variant(spec)
        out = EXPORTS / nm
        export_variant(spec, parts, out)
        print(f"   exported in {time.time() - t0:.1f}s", flush=True)
        if not a.no_gates:
            res = run_gates(spec, parts)
            res["spec"] = asdict(spec)
            (out / "gates.json").write_text(json.dumps(res, indent=1, default=str))
            print("   gates:", json.dumps(res["summary"]), flush=True)
            s = res["summary"]
            if not (s["valid_manifold_positive"] and s["bed220_z60"] and s["interference_zero"]):
                failed.append(nm)
        print(f"   done {time.time() - t0:.1f}s", flush=True)
    if failed:
        print("GATE FAILURES:", ", ".join(failed), flush=True)
        sys.exit(1)
    print("ALL GATES PASS:", ", ".join(names), flush=True)


if __name__ == "__main__":
    main()
