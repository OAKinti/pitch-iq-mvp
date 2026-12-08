"""FieldVZN Shield generator (rev-0.5) - owner feedback on rev-0.3 (printed) and rev-0.4 (Dec 8 2026).

Unvalidated display prototype - not eye protection.

Method: extends shield.py (same ring coordinates s/n/z, SDF + marching cubes for the soft macro form, exact manifold3d
booleans for every mechanical feature).
rev-0.4 (vs rev-0.3): open lens apertures, deeper and narrower front, hinged arms (vertical-axis 2-knuckle hinge, 1.75 mm
filament pin), nose pads, eye+VZN logo and FIELDVZN, and the rev-0.3 back band regenerated for the new ring.
rev-0.5 (vs rev-0.4):
- lens openings wrap 20 mm further round and the top edge is 2 mm higher (temporal FOV 83 -> 106 deg);
- the front's lower edge sweeps gradually into the arm (133 deg included angle), the plan corner is R34, and the hinge
  sits on the straight arm (s 127);
- the lower outline is one smooth curve, with a round 5 mm lower-rim bead;
- a nose-bridge saddle with a round cushion;
- the eye+VZN logo is on the front's side pieces, and FIELDVZN on the right arm.

Usage:  run.sh hardware/glasses/fieldvzn.py [--voxel 0.25] [--no-render]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
import time
from pathlib import Path

import numpy as np
import trimesh
from shapely.geometry import Point, Polygon, box as sbox
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import shield as S  # noqa: E402
from soft import Grid2D, rq, smin, smoothstep as ss  # noqa: E402

import manifold3d as m3  # noqa: E402

NAME = "FieldVZN"
REV = "0.5"
CAPTION = "unvalidated display prototype - not eye protection"
OUT = HERE / "exports" / f"rev-{REV}" / NAME
REN = HERE / "renders" / f"rev-{REV}"

# ── ring: deeper base curve, 3 mm narrower per side at the corners (owner: "very slightly too wide / shallow")
S.R_F, S.X_C = 88.0, 57.0
# rev-0.5: larger plan-view corner (R 22 -> 34) so the front turns into the arms gradually; same overall width
S.R_C, S.X_C = 34.0, 45.0
S.FREEZE_P1 = False

Z_TOP, Z_ARM0 = 26.0, 14.0
CH_TOP = 1.0            # P1 brow: 45 deg bevels on the bed edge (flat <= 2.5 mm)
CH_ARM = 0.6            # arm bottom bed chamfer
R_SOFT = 2.0            # soft radius on non-bed edges of the arms (rev-0.3: 1.5)
R_SOFT_P1 = 2.5         # rev-0.5: P1 edges fully round on the 5 mm lower bead (owner: bottom too sharp)
T_LENS, T_ARM, T_BOSS = 2.25, 4.5, 8.0   # boss 8.0: 1.7 mm outer stop wall past the R3.3 relief (review r2 P0-1)
BROW_LO, BROW_HI, Z_AP_TOP = -0.9, 3.6, 21.0   # rev-0.5: lens opening 2 mm taller (FOV)
EDGE_T = 5.0            # lower rim full-round bead thickness (rev-0.5: 4.0 -> 5.0)
RIM = 4.5               # lower rim height above the lower edge
NOSE_RIM = 4.0
BRIDGE_HALF = 8.0
SA_AP_END = 96.0        # rev-0.5: lens opening wraps 20 mm further round (temporal FOV)
SA_PILLAR = (86.0, 99.0)  # lens wall 2.25 -> arm 4.5 mm
SA_SWEEP = (84.0, 120.0)  # lower edge sweeps up into the arm line over 36 mm (rev-0.4: 22 mm, near-vertical)
S_H = 127.0             # hinge joint plane, now on the straight arm, behind the sweep (rev-0.4: 100, on the corner)
N_AX = 3.0              # hinge axis offset from the inner face
R_K, CL_H = 3.0, 0.3    # knuckle radius, hinge clearance
Z_KT = (20.15, 26.0)    # front knuckle (on P1's bed)
Z_KB = (14.0, 19.85)    # arm knuckle (on the arm's bed)
PIN_HOLE_P1, PIN_HOLE_ARM = 1.95, 2.25   # +0.1: small vertical FDM holes print ~0.1-0.2 undersize (review r2)
PIN_CAP = 1.0
RELIEF = 3.5
PAD_W, PAD_D, PAD_Z0 = 6.5, 9.0, 5.0   # rev-0.5: deeper/wider side nose pads (rev-0.4: 5.5 / 7 / 4)
# rev-0.5 nose-bridge saddle (review r3 P0-2): (n, z) profile = round R2.5 rear cushion at n -7.5 / z 6.5 (rear
# tangent Y 12, bottom Z 4) hulled to the bridge wall with a continuous 45 deg top (prints upside-down), |X| <= 6
SAD_C, SAD_R, SAD_W = (-7.5, 6.5), 2.5, 6.0
BEAD_IN = 1.75          # lower-rim bead: max bulge toward the face (as rev-0.4); the rest of EDGE_T goes outward
EYE_L, EYE_H, EYE_STROKE = 21.0, 9.0, 0.8
VZN_CAP, TXT, TXT_CAP = 3.8, "FIELDVZN", 3.6
DEBOSS = 0.6


def zb_front(sa):
    """lower edge Z of the front: -22 under the pupils, up over the cheeks, sweeping gradually into the arm (Z +14)."""
    # rev-0.5: one smooth rise over the cheeks (rev-0.4 had a two-step wave there)
    return -22.0 + 10.0 * ss(30, 74, sa) + 26.0 * ss(*SA_SWEEP, sa)


def notch_poly4():
    """Nose notch: 17 mm wide at Z -4, 30 mm at Z -16, R7 apex (reviewer P1-1)."""
    k = 6.5 / 12.0
    apex = -4.0 + 8.5 / k
    hb = 8.5 + k * 26.0
    tri = Polygon([(-hb, -30.0), (hb, -30.0), (0.0, apex)])
    return tri.buffer(-7.0, quad_segs=32).buffer(7.0, quad_segs=32)


class D4(S.Design):
    def __init__(self, voxel=0.25):
        super().__init__(voxel)
        R = self.R
        self.sh = S_H
        sa = np.linspace(0, S_H + 12, 1200)
        zb = zb_front(sa)
        pts = [(-s, z) for s, z in zip(sa[::-1], zb[::-1])] + [(s, z) for s, z in zip(sa[1:], zb[1:])]
        pts += [(S_H + 12, 32.0), (-(S_H + 12), 32.0)]
        self.notch = notch_poly4()
        E = Polygon(pts).buffer(0).difference(self.notch)
        self.E1 = S.smooth_poly(E, 6.0, 4.0)          # rev-0.5: rounder outline corners (2 -> 6 / 4)
        self.gE1 = Grid2D(self.E1, -(S_H + 16), S_H + 16, -31, 36, h=0.1)
        # lens apertures (sa, z), both sides
        sp = np.linspace(0, SA_AP_END, 400)
        A = Polygon([(s, z + RIM) for s, z in zip(sp, zb_front(sp))] + [(SA_AP_END, Z_AP_TOP), (0, Z_AP_TOP)]).buffer(0)
        A = A.intersection(sbox(BRIDGE_HALF, -40, SA_AP_END, 40)).difference(self.notch.buffer(NOSE_RIM, quad_segs=16))
        A = S.smooth_poly(A, 6.0, 3.0)
        self.aperture_r = A
        self.aperture = unary_union([A, S.shapely.affinity.scale(A, -1, 1, origin=(0, 0))])
        self.gA = Grid2D(self.aperture, -(S_H + 16), S_H + 16, -31, 36, h=0.1)
        self.gN = Grid2D(self.notch, -(S_H + 16), S_H + 16, -31, 36, h=0.1)
        c = Point(*SAD_C).buffer(SAD_R, quad_segs=32)
        tz = (SAD_C[0] - SAD_R / math.sqrt(2), SAD_C[1] + SAD_R / math.sqrt(2))      # upper-rear 45 deg tangent
        top = tz[1] + (0.6 - tz[0])                                                 # 45 deg line meets the wall
        self.saddle = unary_union([c, Polygon([(SAD_C[0], SAD_C[1] - SAD_R), (0.6, SAD_C[1] - SAD_R), (0.6, top), tz])]).convex_hull
        self.gS = Grid2D(self.saddle, -16.0, 4.0, -2.0, 24.0, h=0.05)
        # arm elevation (sa, z): bottom is the arm's bed (Z +14), top rounded
        self.EA = S.smooth_poly(sbox(S_H - 14, Z_ARM0 - 4, R.s_end, Z_TOP), 2.0, 2.0)
        self.gEA = Grid2D(self.EA, S_H - 18, R.s_end + 4, Z_ARM0 - 8, Z_TOP + 4, h=0.1)

    # ── thickness ──
    def boss(self, sa):
        return ss(S_H - 6, S_H - 3.5, sa) * (1 - ss(S_H + 5, S_H + 10, sa))

    def front_thick(self, sa, z, dE):
        hi = np.full(np.broadcast(sa, z).shape, T_LENS)
        lo = np.zeros_like(hi)
        wbz = ss(Z_AP_TOP - 1.0, Z_AP_TOP + 0.5, z)          # brow bar
        wp = ss(*SA_PILLAR, sa)                               # pillar -> arm section
        hi = hi + wbz * (BROW_HI - hi)
        lo = lo + wbz * BROW_LO
        # lower / nose rim bead, full thickness over the whole rim band (rev-0.5, review r3 P0-1: no pinched ridge)
        wbd = ss(-(RIM + 2.5), -(RIM + 1.0), dE) * (1 - wp)
        deficit = np.maximum(EDGE_T - (hi - lo), 0)
        inward = np.minimum(deficit, BEAD_IN)
        lo = lo - wbd * inward
        hi = hi + wbd * (deficit - inward)
        hi = hi + (T_ARM - hi) * wp
        lo = lo * (1 - wp)
        b = self.boss(sa)
        hi = hi + (T_BOSS - hi) * b
        lo = lo * (1 - b)
        return lo, hi

    def arm_thick(self, sa):
        q = self.sm - sa
        hi = np.full_like(sa, T_ARM)
        lo = np.zeros_like(sa)
        wr = 1 - ss(S.REC_Q1, S.REC_Q1 + 7.0, q)
        hi = hi + (S.REC_N[1] - hi) * wr
        lo = lo + S.REC_N[0] * wr
        b = self.boss(sa)
        hi = hi + (T_BOSS - hi) * b
        return lo, hi, q

    # ── fields ──
    def field(self, part, s, n, Z):
        if part in ("P2", "P3"):
            return super().field(part, s, n, Z)
        R = self.R
        s, n = s[:, None], n[:, None]
        z = Z[None, :]
        st = R.s_tilde(s)
        sa = np.abs(st)
        shape = (len(st), len(Z))
        if part == "P1":
            stb, zbb = np.broadcast_to(st, shape), np.broadcast_to(z, shape)
            dE = self.gE1(stb, zbb)
            lo, hi = self.front_thick(sa, z, dE)
            F = np.maximum(rq(dE, n - hi, R_SOFT_P1), rq(dE, lo - n, R_SOFT_P1))
            F = self._top(F, z, n, lo, hi, CH_TOP)
            # camera: soft raised bezel + 45 deg conical window in the brow (as rev-0.3)
            rho = np.hypot(st, z - S.CAM_Z)
            bez = np.maximum((rho - 7.6 + S.KS * (n - BROW_HI)) / S.S2, np.maximum(n - (BROW_HI + 0.6), BROW_HI - 1.0 - n))
            F = smin(F, bez, 0.8)
            fl = BROW_HI - S.CAM_D
            F = np.maximum(F, -np.maximum(rho - S.CAM_R - S.KS * (n - fl), fl - n))
            # nose pads: plates along the notch edges, 45 deg top (prints upside-down), deepest Z -3..-12
            dn = self.gN(stb, zbb)
            D = np.minimum(PAD_D, np.maximum(0.0, PAD_Z0 - z)) * (1 - ss(-12.0, -17.0, z))
            qx = np.abs(dn - PAD_W / 2) - PAD_W / 2
            qy = np.abs(n - (0.5 - D) / 2) - (0.5 + D) / 2
            pad = rq(qx, qy, 2.0)
            pad = np.where(D > 0.3, pad, 5.0)
            F = smin(F, pad, 1.2)
            # nose-bridge saddle over the notch apex: rests on the bridge of the nose
            sad = rq(self.gS(np.broadcast_to(n, shape), zbb), np.abs(stb) - SAD_W, 2.0)
            F = smin(F, sad, 1.0)
            # open lens apertures (soft-edged)
            dA = self.gA(stb, zbb)
            F = rq(F, -dA, np.clip(0.45 * (hi - lo), 1.0, 2.2))   # opening edges: ~R2.2 on the rim, R1 on thin walls
            F = self._top(F, z, n, lo, hi, CH_TOP)
            return F
        # arms (A): right-side-up print, bed at Z +14
        dE = self.gEA(np.broadcast_to(sa, shape), np.broadcast_to(z, shape))
        lo, hi, q = self.arm_thick(sa)
        F = np.maximum(rq(dE, n - hi, R_SOFT), rq(dE, lo - n, R_SOFT))
        F = np.maximum(F, Z_ARM0 - z)
        F = np.maximum(F, (Z_ARM0 + CH_ARM - z + n - hi) / S.S2)
        F = np.maximum(F, (Z_ARM0 + CH_ARM - z + lo - n) / S.S2)
        pk = self._pocket_sdf(q, n, z, shrink=0.15)
        return np.maximum(F, -pk)

    def bounds(self, part):
        if part == "P1":
            return (-97.0, 97.0), (-95.0, S.Y_F + 8.0), (-24.0, Z_TOP + 0.6)
        if part == "A":
            R = self.R
            ss_ = np.linspace(S_H - 14, R.s_end + 2, 300)
            pts = np.concatenate([R.xy(ss_, np.full_like(ss_, -3.0)), R.xy(ss_, np.full_like(ss_, 14.0))])
            pts = pts[pts[:, 0] > 0]
            lo, hi = pts.min(0) - 3, pts.max(0) + 3
            return (lo[0], hi[0]), (lo[1], hi[1]), (Z_ARM0 - 1.0, Z_TOP + 2.0)
        return super().bounds(part)

    def active(self, part, s, n):
        if part == "P1":
            sa = np.abs(self.R.s_tilde(s))
            return (n > -PAD_D - 3.0) & (n < 12.5) & (sa < S_H + 10)
        if part == "A":
            st = self.R.s_tilde(s)
            return (n > -3.0) & (n < 12.5) & (st > S_H - 14) & (st < self.sm + 3)
        return super().active(part, s, n)


# ───────────────────────────── exact ops ─────────────────────────────────────
def local_frame(R):
    """Right-side hinge frame at S_H: x toward the arm end, y = outward normal (n), z up."""
    p, t, nr = R.at(S_H)
    return p, t, nr


def L(R, man):
    p, t, nr = local_frame(R)
    M = np.array([[t[0], nr[0], 0, p[0]], [t[1], nr[1], 0, p[1]], [0, 0, 1, 0]], float)
    return man.transform(M)


def cube(x0, x1, y0, y1, z0, z1):
    return m3.Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0])


def cyl(r, z0, z1, y=N_AX, x=0.0, seg=96):
    return m3.Manifold.cylinder(z1 - z0, r, r, seg).translate([x, y, z0])


def hinge_ops_front(R):
    big = 40.0
    disc = cyl(R_K, Z_KT[0], Z_KT[1] + 1.0)
    cut = cube(-CL_H / 2, big, -15, 20, -40, 40) - disc
    cut = cut + cyl(R_K + CL_H, Z_KB[0] - 1.0, Z_KT[0])
    cut = cut + cube(-RELIEF, -CL_H / 2, -15, N_AX, Z_KB[0] - 1.0, Z_KT[0])
    cut = cut + cyl(PIN_HOLE_P1 / 2, Z_KT[0] - 1.0, Z_TOP - PIN_CAP)
    return L(R, cut)


def hinge_ops_arm(R):
    big = 40.0
    disc = cyl(R_K, Z_KB[0] - 1.0, Z_KB[1])
    cut = cube(-big, CL_H / 2, -15, 20, -40, 40) - disc
    cut = cut + cyl(R_K + CL_H, Z_KB[1], Z_TOP + 2.0)
    cut = cut + cube(CL_H / 2, RELIEF, -15, N_AX, Z_KB[1], Z_TOP + 2.0)
    cut = cut + cyl(PIN_HOLE_ARM / 2, Z_KB[0] - 1.0, Z_KB[1] + 1.0)
    return L(R, cut)


def mirror_x(man):
    return man.mirror([1.0, 0.0, 0.0])


def deboss(origin, u, v, w, shape2d, depth, shear):
    """Recess whose cross-section at depth d is shifted by d along `shear` (deeper = lower in print)."""
    over = 1.0
    # orient(+1): exteriors CCW, holes CW, so the eye's inner opening and letter counters stay un-recessed
    polys = [S.orient(p, 1.0) for p in S._polys(shape2d)]
    cs = m3.CrossSection([np.asarray(p.exterior.coords)[:-1] for p in polys] +
                         [np.asarray(r.coords)[:-1] for p in polys for r in p.interiors])
    body = cs.extrude(depth + over)
    u, v, w, sh = (np.asarray(a, float) for a in (u, v, w, shear))
    M = np.zeros((3, 4))
    M[:, 0], M[:, 1], M[:, 2] = u, v, w - sh
    M[:, 3] = np.asarray(origin, float) - w * depth + sh * depth
    return body.transform(M)


def eye_logo():
    outer = S.vesica(EYE_L, EYE_H)
    inner = S.vesica(EYE_L - 2 * EYE_STROKE * 1.9, EYE_H - 2 * EYE_STROKE)
    ring = outer.difference(inner)
    vzn = S.text_geom("VZN", VZN_CAP)
    return unary_union([ring, vzn]), vzn


def arm_face_frame(R, s_mid, side):
    """Outer-face frame of the RIGHT arm at arc length s_mid; mirrored for the left (text stays readable)."""
    p, t, nr = R.at(s_mid)
    w = np.array([nr[0], nr[1], 0.0])
    back = np.array([t[0], t[1], 0.0])
    o = np.array([p[0], p[1], 0.0]) + w * T_ARM
    if side < 0:
        o, w, back = o * [-1, 1, 1], w * [-1, 1, 1], back * [-1, 1, 1]
        u = back                    # viewer at -X reads toward the back
    else:
        u = -back                   # viewer at +X reads toward the front
    return o, u, np.array([0, 0, 1.0]), w


def build(D: D4, log=print):
    R1, R = D.R, D.R2
    t0 = time.time()
    raw = {p: D.mesh(p) for p in ("P1", "A", "P2", "P3")}
    for k, v in raw.items():
        log(f"   {k} MC {time.time() - t0:.1f}s faces={len(v.faces)} watertight={v.is_watertight}")
    M = {k: S.mf(v) for k, v in raw.items()}
    feats = {}
    ZB, ZT = -40.0, Z_TOP + 5.0
    # ── P1 front: hinges both sides
    hf = hinge_ops_front(R1)
    M["P1"] = M["P1"] - hf - mirror_x(hf)
    # ── arm (right), receiver pocket + nub dimple (as rev-0.3 P1), hinge
    sq = (lambda u: R1.s_from_q(u, 1))
    pk = unary_union([S.ring_poly(R1, sq, S.POCKET_Q[0], S.POCKET_Q[1], *S.POCKET_HEAD_N),
                      S.ring_poly(R1, sq, -4.0, S.POCKET_Q[0] + 0.5, *S.POCKET_NECK_N)])
    qc = 0.5 * (S.HOOK_Q[0] + S.HOOK_Q[1])
    nb = S.HOOK_N[1] + S.CL
    arm = M["A"] - S.prism(pk, S.POCKET_Z0, ZT)
    arm = arm - S.hull_local(R1, sq, S.frustum_pts(qc - 1.5 - S.CL, qc + 1.5 + S.CL, 19.5 - S.CL, 24.5 + S.CL,
                                                    nb - 0.2, S.NUB_H + 0.2, 1.05))
    arm = arm - hinge_ops_arm(R1)
    armL = mirror_x(arm)
    # ── logos. rev-0.5: the eye+VZN mark sits on the front's new side piece (both sides, just behind the lens
    # opening, where the arm visually starts); FIELDVZN on the right arm behind it. Recesses are sheared toward
    # each part's bed: up for P1 (printed upside-down), down for the arms (right-side-up).
    logo, vzn = eye_logo()
    s_eye = S_H - 6.5 - EYE_L / 2                       # ends before the hinge boss ramp
    rec0 = D.sm - S.REC_Q1 - 7.0
    s_txt0 = S_H + 11.0                                 # after the arm's boss ramp
    avail = rec0 - s_txt0 - 1.0
    nat = S.text_geom(TXT, TXT_CAP)
    txt = S.text_geom(TXT, TXT_CAP, length=min(avail, nat.bounds[2] - nat.bounds[0]))
    feats.update(eye_stroke_mm=EYE_STROKE, vzn_stroke_min_mm=S.stroke_min(vzn), txt_stroke_min_mm=S.stroke_min(txt),
                 txt_len_mm=round(txt.bounds[2] - txt.bounds[0], 2), txt_avail_mm=round(avail, 1), eye_len_mm=EYE_L,
                 eye_on="P1 side pieces", eye_s=(round(s_eye - EYE_L / 2, 1), round(s_eye + EYE_L / 2, 1)),
                 eye_clear_of_aperture_mm=round(s_eye - EYE_L / 2 - SA_AP_END, 1),
                 eye_clear_of_pillar_ramp_mm=round(s_eye - EYE_L / 2 - SA_PILLAR[1], 1))
    s_txt = s_txt0 + feats["txt_len_mm"] / 2
    feats["txt_end_s"] = round(s_txt + feats["txt_len_mm"] / 2, 1)
    feats["receiver_start_s"] = round(rec0, 1)
    zc_arm = 0.5 * (Z_ARM0 + CH_ARM + Z_TOP - R_SOFT) + 0.3
    zc_p1 = 19.5
    up, down = np.array([0, 0, 1.0]), np.array([0, 0, -1.0])
    cutsP1 = []
    for side in (1, -1):
        o, u, v, w = arm_face_frame(R1, s_eye, side)
        cutsP1.append(deboss(o + v * zc_p1, u, v, w, logo, DEBOSS, up))
    M["P1"] = M["P1"] - m3.Manifold.batch_boolean(cutsP1, m3.OpType.Add)
    o, u, v, w = arm_face_frame(R1, s_txt, 1)
    arm = arm - deboss(o + v * zc_arm, u, v, w, txt, DEBOSS, down)
    M["AR"], M["AL"] = arm, armL
    del M["A"]
    # ── back band P2/P3: rev-0.3 exact ops on the new ring
    band_ops(D, M)
    out = {}
    for k, v in M.items():
        assert v.status() == m3.Error.NoError, (k, v.status())
        v = M[k] = v.simplify(0.002)
        out[k] = S.tm(v)
        log(f"   {k}: watertight={out[k].is_watertight} bodies={len(out[k].split(only_watertight=False))} "
            f"vol={out[k].volume:.0f}")
    return out, M, feats


def band_ops(D, M):
    R = D.R2
    sm = D.sig_mouth
    ZB, ZT = -40.0, Z_TOP + 5.0

    def hook_outline(side):
        sq = (lambda u, sd=side: R.s_from_q(u, sd))
        head = sbox(S.HOOK_Q[0], S.HOOK_N[0], S.HOOK_Q[1], S.HOOK_N[1])
        head = head.buffer(-0.6, join_style=1).buffer(0.6, quad_segs=8)
        neck = sbox(-3.0, S.TG[0], S.HOOK_Q[0] + 0.5, S.TG[1])
        return S.ring_shape(R, sq, unary_union([head, neck]))

    s2 = lambda u: R.s_from_sigma(u)          # noqa: E731
    p2_band = S.ring_poly(R, s2, D.sig_p2[0] + S.HOOK_Q[1] + 3.0, D.sig_p2[1] + 0.5, S.TG_R[0], S.TG_R[1])
    M["P2"] = M["P2"] ^ S.prism(unary_union([p2_band, hook_outline(-1)]), ZB, ZT)
    clip3 = hook_outline(1).union(S.ring_poly(R, lambda u: R.s_from_q(u, 1), -30.0, -3.0, -5.0, 15.0))
    keep3 = S.ring_poly(R, lambda u: R.s_from_sigma(u), D.sig_p3[0] - 2, sm - 3.0, -5.0, 15.0)
    M["P3"] = M["P3"] ^ S.prism(unary_union([clip3, keep3]), ZB, ZT)
    qc = 0.5 * (S.HOOK_Q[0] + S.HOOK_Q[1])
    for side, part in ((-1, "P2"), (1, "P3")):
        sq = (lambda u, sd=side: R.s_from_q(u, sd))
        hs = unary_union([sbox(-5.0, S.HSLIT_N[0], S.HOOK_Q[1] + 2.0, S.HSLIT_N[1]),
                          Point(-5.0, 0.5 * sum(S.HSLIT_N)).buffer(0.5 * (S.HSLIT_N[1] - S.HSLIT_N[0]), quad_segs=16)])
        M[part] = M[part] - S.prism(S.ring_shape(R, sq, hs), ZB, ZT)
        n0 = S.HOOK_N[1] - 0.2
        h = S.NUB2_TOP - n0
        inset = S.KS * h
        hq, z0, z1 = 0.45, 20.45, 23.55
        M[part] = M[part] + S.hull_local(R, sq, S.frustum_pts(qc - hq - inset, qc + hq + inset, z0 - inset, z1 + inset,
                                                              n0, h, inset))
    tip = D.sig_p2[1]
    slit = sbox(tip - S.SLIT_L, S.SLIT_N[0], tip + 2.0, S.SLIT_N[1])
    slit = unary_union([slit, Point(tip - S.SLIT_L, 0.5 * sum(S.SLIT_N)).buffer(0.5 * (S.SLIT_N[1] - S.SLIT_N[0]),
                                                                                  quad_segs=16)])
    M["P2"] = M["P2"] - S.prism(S.ring_shape(R, s2, slit), ZB, ZT)
    M["P2"] = M["P2"] + S.hull_local(R, s2, S.tooth_pts(-1.0, tip, S.TG_R[1]))
    cuts3 = S.rail_cavity(R, s2)
    W = S.WIN
    for k in range(S.N_POS):
        tip_k = S.TIP_GAP + S.PITCH * (S.N_POS - 1 - k)
        a, b = tip_k + W["w0"], tip_k + W["w1"]
        wc = 0.5 * (a + b)
        za, zb = W["z"]
        hexa = [(a, za), (a, zb), (b, zb), (b, za), (wc, za - W["v"])]
        pts = [(S.SIG_E - w, n, z) for (w, z) in hexa for n in (S.RAIL_N[2] - 0.3, S.RAIL_N[3] + 0.6)]
        cuts3.append(S.hull_local(R, s2, pts))
        big = list(Polygon(hexa).buffer(S.WIN_CH + 0.3, join_style=2).exterior.coords)[:-1]
        pts = [(S.SIG_E - w, S.RAIL_N[3] - S.WIN_CH, z) for (w, z) in hexa] + \
              [(S.SIG_E - w, S.RAIL_N[3] + 0.3, z) for (w, z) in big]
        cuts3.append(S.hull_local(R, s2, pts))
    M["P3"] = M["P3"] - m3.Manifold.batch_boolean(cuts3, m3.OpType.Add)


# ───────────────────────────── print orientation, gates ───────────────────────
def orient_flat(m, flip):
    mm = m.copy()
    if flip:
        mm.apply_transform(trimesh.transformations.rotation_matrix(math.pi, [0, 1, 0]))
    from scipy.spatial import ConvexHull
    v = mm.vertices[:, :2]
    hv = v[ConvexHull(v).vertices]
    best = None
    for a in np.radians(np.arange(0, 180, 1.0)):
        c, s_ = math.cos(a), math.sin(a)
        r = hv @ np.array([[c, s_], [-s_, c]])
        ext = r.max(0) - r.min(0)
        margin = min(S.BED[0] - 2 * S.BRIM - ext[0], S.BED[1] - 2 * S.BRIM - ext[1])
        if best is None or margin > best[0]:
            best = (margin, a)
    mm.apply_transform(trimesh.transformations.rotation_matrix(best[1], [0, 0, 1]))
    lo, hi = mm.bounds
    mm.apply_translation([-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]])
    return mm, math.degrees(best[1])


FLIP = {"P1": True, "AR": False, "AL": False, "P2": True, "P3": True}
FN = {"P1": "P1_front.stl", "AR": "A_arm_right.stl", "AL": "A_arm_left.stl", "P2": "P2_band_left.stl",
      "P3": "P3_band_right.stl"}


def gate(D, files, feats):
    import build as B
    res = dict(variant=NAME, rev=REV, caption=CAPTION, parts={}, interference_mm3={}, min_gap_mm={}, files={})
    meshes, M = {}, {}
    for k, (fp, fa) in files.items():
        mp, m = trimesh.load(fp), trimesh.load(fa)
        meshes[k], M[k] = m, S.mf(m)
        comps = mp.split(only_watertight=False)
        oh, _ = S.overhang(mp, bed_tol=1.25)
        ws = B.wall_samples(m, n=3000)
        ext = mp.extents
        res["files"][k] = dict(print=Path(fp).name, sha256=hashlib.sha256(Path(fp).read_bytes()).hexdigest())
        res["parts"][k] = dict(
            watertight=bool(mp.is_watertight), bodies=int(len(comps)),
            bodies_watertight=int(sum(c.is_watertight for c in comps)), volume_mm3=round(float(mp.volume), 1),
            bbox_print_mm=[round(float(e), 1) for e in ext],
            fits_250x210_with_6mm_brim=bool(ext[0] + 2 * S.BRIM <= S.BED[0] and ext[1] + 2 * S.BRIM <= S.BED[1]),
            overhang_area_mm2=round(oh, 1),
            wall=dict((kk, round(vv, 2) if isinstance(vv, float) else vv) for kk, vv in (ws or {}).items()))
    names = list(M)
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            res["interference_mm3"][f"{a}~{b}"] = round(float((M[a] ^ M[b]).volume()), 4)
            g = float(M[a].min_gap(M[b], 3.0))
            if g < 3.0:
                res["min_gap_mm"][f"{a}~{b}"] = round(g, 3)
    # fit (front = lens plane / brow; arms+front for temples)
    R = D.R
    fit = {}
    y_at = lambda x: float(np.interp(x, R.p[(R.s < 60), 0], R.p[(R.s < 60), 1]))  # noqa: E731
    fit["cornea_to_lens_plane_mm"] = round(y_at(32.0), 2)
    fit["glabella_to_brow_mm"] = round(S.Y_F + BROW_LO - 12.0, 2)
    a, b, yc = S.head(S.ell_perim(78, 100))
    side = np.concatenate([meshes[k].vertices for k in ("P1", "AR", "AL")])
    sel = (side[:, 2] > 9) & (side[:, 1] < -10) & (side[:, 1] > -120)
    fit["temple_clear_nominal_mm"] = round(float(S.plan_clear(side[sel, :2], a, b, yc).min()), 2)
    for C in (540, 600):
        aa, bb, yy = S.head(C)
        fit[f"temple_clear_head{C}_mm"] = round(float(S.plan_clear(side[sel, :2], aa, bb, yy).min()), 2)
    allv = np.concatenate([m.vertices for m in meshes.values()])
    e = (allv[:, 1] < -80) & (allv[:, 1] > -110) & (np.abs(allv[:, 0]) > 50)
    fit["ear_top_clearance_mm"] = round(float(allv[e, 2].min()), 2)
    bv = np.concatenate([meshes[k].vertices for k in ("P2", "P3")])
    fit["band_clear_562_nominal_mm"] = round(float(S.plan_clear(bv[bv[:, 2] > 8, :2], a, b, yc).min()), 2)
    fit["sizing"] = sizing(D)
    fit["fov_right_eye"] = fov(D)
    fit["arm_transition_included_angle_deg"] = transition_angle()
    res["fit"] = fit
    res["features"] = feats
    res["hinge"] = dict(axis_from_inner_face_mm=N_AX, knuckle_r_mm=R_K, clearance_mm=CL_H,
                        knuckle_wall_mm=round(N_AX - PIN_HOLE_ARM / 2, 2),
                        stop_wall_mm=round(T_BOSS - N_AX - R_K - CL_H, 2), pin="1.75 mm filament, 11.0 mm long",
                        hole_front_mm=PIN_HOLE_P1, hole_arm_mm=PIN_HOLE_ARM, front_knuckle_z=Z_KT, arm_knuckle_z=Z_KB,
                        outward_play_deg=round(math.degrees(CL_H / math.hypot(R_K + 0.5, T_BOSS - N_AX)), 1))
    P = res["parts"]
    gp = dict(
        one_watertight_body=all(r["watertight"] and r["bodies"] == 1 and r["bodies_watertight"] == 1 for r in P.values()),
        bed_250x210_brim=all(r["fits_250x210_with_6mm_brim"] for r in P.values()),
        interference_zero=all(v < 1e-3 for v in res["interference_mm3"].values()),
        hinge_gap_ge_0p25=all(v >= 0.25 for k, v in res["min_gap_mm"].items() if "A" in k and "P1" in k),
        wall_p5_ge_1p6=all((r["wall"].get("p5") or 0) >= 1.6 for r in P.values()),
        knuckle_wall_ge_1p6=res["hinge"]["knuckle_wall_mm"] >= 1.6,
        stop_wall_ge_1p6=res["hinge"]["stop_wall_mm"] >= 1.6,
        overhang_arms_band_le_15mm2=all(P[k]["overhang_area_mm2"] <= 15 for k in ("AR", "AL", "P2", "P3")),
        cornea_ge_12=fit["cornea_to_lens_plane_mm"] >= 12, glabella_ge_4=fit["glabella_to_brow_mm"] >= 4,
        temples_ge_2=fit["temple_clear_nominal_mm"] >= 2, ear_top_ge_8=fit["ear_top_clearance_mm"] >= 8,
        sizes_540_600_in_range=all(r["in_range"] for r in fit["sizing"] if r["head_C"] in (540, 600)),
        text_stroke_ge_0p6=min(feats["vzn_stroke_min_mm"], feats["txt_stroke_min_mm"]) >= 0.6,
        text_before_receiver=feats["txt_end_s"] <= feats["receiver_start_s"],
        fov_temporal_ge_100=fit["fov_right_eye"]["temporal_deg"] >= 100,
        fov_up_ge_33_down_ge_30=fit["fov_right_eye"]["up_deg"] >= 33 and fit["fov_right_eye"]["down_deg"] >= 30,
        arm_transition_ge_120deg=fit["arm_transition_included_angle_deg"] >= 120,
        eye_logo_clear_of_opening_and_ramp=min(feats["eye_clear_of_aperture_mm"], feats["eye_clear_of_pillar_ramp_mm"]) >= 0,
    )
    res["gates"] = gp
    res["pass"] = all(gp.values())
    return res, meshes


def fov(D):
    """Field of view through the right lens opening from the right eye's rotation centre (pupil X 32, 13 mm behind
    the cornea plane): temporal / nasal (plan) and up / down (within 10 deg of straight ahead)."""
    R = D.R
    b = np.array(D.aperture_r.exterior.segmentize(0.5).coords)
    P = np.c_[R.xy(np.clip(b[:, 0], 0, None), np.zeros(len(b))), b[:, 1]]
    d = P - np.array([32.0, -13.0, 0.0])
    h = np.degrees(np.arctan2(d[:, 0], d[:, 1]))
    v = np.degrees(np.arctan2(d[:, 2], np.hypot(d[:, 0], d[:, 1])))
    near = np.abs(h) < 10
    return dict(temporal_deg=round(float(h.max()), 1), nasal_deg=round(float(-h.min()), 1),
                up_deg=round(float(v[near].max()), 1), down_deg=round(float(-v[near].min()), 1))


def transition_angle():
    """Smallest included angle (deg) between the arm's straight lower edge and the front's lower-edge sweep."""
    sa = np.linspace(SA_SWEEP[0] - 5, SA_SWEEP[1] + 5, 4000)
    slope = np.abs(np.gradient(zb_front(sa), sa)).max()
    return round(180.0 - math.degrees(math.atan(slope)), 1)


def sizing(D):
    R = D.R2
    ss_ = np.linspace(R.s_end, R.L - R.s_end, 4000)
    back = R.p[np.clip((ss_ / R.ds).astype(int), 0, len(R.p) - 1)]
    y0b = back[:, 1].min()

    def blen(k_s):
        b2 = back.copy()
        b2[:, 1] = S.Y_END + (b2[:, 1] - S.Y_END) * k_s
        return float(np.linalg.norm(np.diff(b2, axis=0), axis=1).sum())

    L0 = blen(1.0)
    rows = []
    for C in (540, 550, 562.3, 570, 580, 590, 600):
        aa, bb, yy = S.head(C)
        k_s = ((yy - bb - 0.5) - S.Y_END) / (y0b - S.Y_END)
        pos = S.K_NOM - (blen(k_s) - L0) / S.PITCH
        rows.append(dict(head_C=C, detent_position=round(pos, 2), in_range=bool(-0.5 <= pos <= S.N_POS - 1 + 0.5)))
    return rows


def coupon(M_front, M_arm, R, out):
    """15-minute hinge coupon: the real hinge ends of P1 and the right arm + a 3-bore pin-fit block."""
    p, t, nr = local_frame(R)
    T = np.array([[t[0], nr[0], 0, p[0]], [t[1], nr[1], 0, p[1]], [0, 0, 1, 0]], float)
    fbox = cube(-9.0, 4.0, -4.0, 9.0, Z_ARM0 - 1, Z_TOP + 1).transform(T)
    abox = cube(-4.0, 10.0, -4.0, 9.0, Z_ARM0 - 1, Z_TOP + 1).transform(T)
    f = S.tm((M_front ^ fbox).simplify(0.002))
    a = S.tm((M_arm ^ abox).simplify(0.002))
    blk = cube(0, 22, 0, 8, 0, 8)
    for i, d in enumerate((1.85, 1.95, 2.05)):
        blk = blk - m3.Manifold.cylinder(7.01, d / 2, d / 2, 64).translate([4 + 7 * i, 4, 1.0])   # closed at the bed, open on top (as P1)
        for k in range(i + 1):                                                 # notch marks: 1, 2, 3 ticks
            x0 = 4 + 7 * i - 0.4 - 0.75 * i + 1.5 * k
            blk = blk - cube(x0, x0 + 0.8, 7.0, 8.1, 7.0, 8.1)
    b = S.tm(blk)
    fp, _ = orient_flat(f, True)
    ap, _ = orient_flat(a, False)
    ap.apply_translation([0, 25, 0])
    b.apply_translation([-11, -30, 0])
    cp = trimesh.util.concatenate([fp, ap, b])
    cp.export(out / "COUPON_hinge_test.stl")
    return dict(parts=3, bores_mm=[1.85, 1.95, 2.05], note="1 tick = 1.85, 2 = 1.95, 3 = 2.05 (blind, open on top)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--voxel", type=float, default=0.25)
    ap.add_argument("--no-render", action="store_true")
    a = ap.parse_args()
    t0 = time.time()
    D = D4(a.voxel)
    R = D.R
    print(f"ring L={R.L:.1f} s_end={R.s_end:.1f} sig_mouth={D.sig_mouth:.1f} hinge s={S_H} "
          f"P2 sigma {D.sig_p2} P3 sigma {D.sig_p3}", flush=True)
    meshes, M, feats = build(D)
    OUT.mkdir(parents=True, exist_ok=True)
    stage = OUT / "_staging"
    asm = OUT / "_assembly"
    stage.mkdir(exist_ok=True)
    asm.mkdir(exist_ok=True)
    files = {}
    for k, m in meshes.items():
        mp, _ = orient_flat(m, FLIP[k])
        S.export_clean(mp, stage / FN[k])
        S.export_clean(m, stage / ("asm_" + FN[k]))
        files[k] = (stage / FN[k], stage / ("asm_" + FN[k]))
    res, am = gate(D, files, feats)
    res["voxel_mm"] = a.voxel
    res["build_s"] = round(time.time() - t0, 1)
    print(json.dumps(res["gates"], indent=1))
    print("parts:", json.dumps({k: {kk: v[kk] for kk in ("bbox_print_mm", "volume_mm3", "overhang_area_mm2", "bodies", "wall")}
                                for k, v in res["parts"].items()}, indent=1))
    print("fit:", json.dumps({k: v for k, v in res["fit"].items()}, indent=1))
    print("features:", res["features"], "hinge:", res["hinge"])
    print("gaps:", res["min_gap_mm"], "interf:", res["interference_mm3"])
    import shutil
    if res["pass"]:
        for k in files:
            shutil.move(str(stage / FN[k]), str(OUT / FN[k]))
            shutil.move(str(stage / ("asm_" + FN[k])), str(asm / FN[k]))
        res["coupon"] = coupon(M["P1"], M["AR"], R, OUT)
        (OUT / "gates.json").write_text(json.dumps(res, indent=1))
        print(f"PASS - STLs written to {OUT} ({time.time() - t0:.0f}s)")
    else:
        (stage / "gates.json").write_text(json.dumps(res, indent=1))
        print("GATES FAILED - see", stage)
    return 0 if res["pass"] else 1


if __name__ == "__main__":
    sys.exit(main())
