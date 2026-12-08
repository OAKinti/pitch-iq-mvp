"""Rev-0.3 "PitchShield" - owner-directed wraparound ring frame, 3 printed parts (P1 front, P2/P3 back band).

Unvalidated display prototype - not eye protection.

Method (extends soft.py): every part is a band of vertical walls along ONE closed plan curve G (the ring's inner
face). Points are expressed in ring coordinates (s = arc length along G, n = signed normal offset, outward +,
z = height). Macro forms (rounded edges, brow rim, bead, pod, camera bezel, louvres) are exact-ish distance fields
meshed by marching cubes (soft.py helpers); every mechanical / dimensional feature - joint pockets, tongue outlines,
fork slits, ratchet teeth, rail windows, friction nubs, eye windows and the PITCHIQ deboss - is an exact
manifold3d boolean applied after meshing. All printed parts share one coplanar top edge at Z = +26 and print
upside-down on it; every recess is sheared 45 deg (deeper = lower in print) so nothing needs supports.

Usage:  run.sh hardware/glasses/shield.py [--voxel 0.25] [--no-render] [--render-only]
"""
from __future__ import annotations

import argparse
import json
import math
import sys
import time
from functools import reduce
from pathlib import Path

import numpy as np
import shapely
import trimesh
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Point, Polygon, box as sbox
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from soft import Grid2D, rq, smin, smoothstep  # noqa: E402

import manifold3d as m3  # noqa: E402

NAME = "PitchShield"
CAPTION = "unvalidated display prototype - not eye protection"
OUT = HERE / "exports" / "rev-0.3" / NAME
REN = HERE / "renders" / "rev-0.3"
S2 = math.sqrt(2.0)
KS = 1.3                # slope of every SDF 'self-supporting' flank (52 deg from horizontal, margin over 45)

# ───────────────────────────── parameters (mm) ─────────────────────────────
Z_TOP = 26.0            # coplanar top edge of every part = print bed
CH = 0.4                # 45 deg elephant-foot chamfer on bed edges
R_EDGE = 1.5            # soft radius on every non-bed external edge
# ring plan curve G (inner face), printed at the TIGHTEST buckle position
R_F, Y_F = 100.0, 22.0  # front arc radius, shield inner face Y at X=0
R_C, X_C = 22.0, 60.0   # corner (side-shield) arc radius, centre X
R_B, Y_BACK = 84.0, -180.5   # back circle radius (concentric overlap), back inner point (tightest)
Y_END = -114.0          # P1 arm end (receiver mouth)
# walls (multiples of 0.45 mm extrusion width)
T_SHIELD, T_PANEL, T_ARM, T_BAND = 2.25, 1.8, 4.5, 3.6
BROW_LO, BROW_HI, BROW_Z = -0.9, 3.6, 20.0     # 4.5 mm brow rim, Z +20..+26
EDGE_T = 3.15           # lower-edge bead thickness (allows R1.5 both faces)
# tongue (P2 everywhere, P3 front) and joints
CL = 0.30               # sliding clearance per side
TG = (2.1, 6.6)         # tongue n-range (4.5 thick: 1.8 prong + 0.9 slit + 1.8 prong)
TG_Z0 = 14.0            # tongue / band bottom Z
HOOK_Z0 = 17.0          # hook (drop-in) bottom Z
HOOK_Q = (9.3, 15.7)    # hook head along q (distance forward from arm end)
HOOK_N = (0.75, 7.95)
POCKET_Q = (9.0, 16.0)
POCKET_HEAD_N = (HOOK_N[0] - CL, HOOK_N[1] + CL)
POCKET_NECK_N = (TG[0] - CL, TG[1] + CL)
POCKET_Z0 = HOOK_Z0 - CL
REC_N = (POCKET_HEAD_N[0] - 1.8, POCKET_HEAD_N[1] + 2.25)   # outer wall 2.25 (keeps 1.65 behind the nub dimple)
REC_Z0 = 14.0
REC_Q1 = POCKET_Q[1] + 2.25   # receiver front wall end
NUB_H = 0.6             # friction nub height (engagement 0.3 into a 0.6-deep dimple with 0.3 clearance)
# rear rail (on P3) + ratchet (on P2)
RAIL_N = (0.0, TG[0] - CL, TG[1] + CL, TG[1] + CL + 1.8)     # inner wall | cavity | outer wall
RAIL_Z0 = 9.2
SIG_E = -24.0           # rail closed end (sigma; sigma = L/2 - s, right side +)
N_POS, PITCH = 13, 5.0
TIP_GAP = 0.3
SLIT_N = (TG[0] + 1.8, TG[0] + 2.7)
SLIT_L = 22.0
TOOTH = dict(w0=4.5, w1=6.5, w2=7.0, h=1.0, z=(17.0, 23.0))   # rel. to tongue tip
WIN = dict(w0=4.2, w1=7.3, z=(16.5, 23.5), v=1.8)
RAIL_W = TIP_GAP + PITCH * (N_POS - 1) + WIN["w1"] + 6.0       # cavity length (entrance beyond last window)
# features
CAM_Z, CAM_R, CAM_D = 18.0, 4.0, 1.2
LOGO = "PITCHIQ"
LOGO_Y = (-62.0, -88.0)
LOGO_CAP = 4.8
DEBOSS = 0.6
EYE_Y = (-45.0, -59.0)
EYE_H, EYE_D = 7.0, 0.9
POD = dict(L=40.0, H=14.0, zc=18.0, h=2.5)


def L_of(r):
    return r.L


# ───────────────────────────── ring curve ──────────────────────────────────
class Ring:
    def __init__(self, ds=0.1, y_back=Y_BACK, y_center_override=None):
        yc = Y_F - R_F
        a = math.asin(X_C / (R_F - R_C))
        y1 = yc + math.sqrt((R_F - R_C) ** 2 - X_C ** 2)
        th = np.linspace(-a, a, 1200)
        front = Polygon(list(zip(R_F * np.sin(th), yc + R_F * np.cos(th))) + [(0, yc)])
        yb = y_back + R_B
        hull = unary_union([front, Point(X_C, y1).buffer(R_C, quad_segs=512),
                            Point(-X_C, y1).buffer(R_C, quad_segs=512),
                            Point(0, yb).buffer(R_B, quad_segs=1024)]).convex_hull
        ring = LineString(hull.exterior.coords)
        if hull.exterior.is_ccw:
            ring = LineString(list(hull.exterior.coords)[::-1])    # clockwise: from the front centre toward +X
        L = ring.length
        d0 = ring.project(Point(0, Y_F))
        n = int(round(L / ds))
        ds = L / n
        self.s = np.arange(n) * ds
        pts = shapely.get_coordinates(shapely.line_interpolate_point(ring, (d0 + self.s) % L))
        self.p = pts
        self.L = L
        # smooth tangent over +-1 mm (hull facets)
        k = max(1, int(round(1.0 / ds)))
        t = np.roll(pts, -k, 0) - np.roll(pts, k, 0)
        t /= np.linalg.norm(t, axis=1)[:, None]
        self.t = t
        self.nrm = np.column_stack([-t[:, 1], t[:, 0]])          # left of a clockwise walk = outward
        assert self.nrm[0, 1] > 0.99, self.nrm[0]
        self.kd = cKDTree(pts)
        self.ds = ds
        self.y_center_back = yb
        self.y1 = y1
        # arm end (right side): first s past the corner with y <= Y_END
        right = (self.s < L / 2) & (pts[:, 0] > 0)
        idx = np.nonzero(right & (pts[:, 1] <= Y_END))[0][0]
        self.s_end = float(self.s[idx])
        # straight segment end (tangent point on the back circle)
        r_back = np.hypot(pts[:, 0], pts[:, 1] - yb)
        on_c = right & (np.abs(r_back - R_B) < 0.02) & (pts[:, 1] < y1)
        self.s_tan = float(self.s[np.nonzero(on_c)[0][0]])

    def locate(self, x, y):
        q = np.column_stack([np.ravel(x), np.ravel(y)])
        _, i = self.kd.query(q)
        d = q - self.p[i]
        s = (self.s[i] + np.einsum("ij,ij->i", d, self.t[i])) % self.L
        n = np.einsum("ij,ij->i", d, self.nrm[i])
        return s.reshape(np.shape(x)), n.reshape(np.shape(x))

    def at(self, s):
        """point, tangent, outward normal at arc length s (linear interp)."""
        s = np.asarray(s, float) % self.L
        f = s / self.ds
        i0 = np.floor(f).astype(int) % len(self.s)
        i1 = (i0 + 1) % len(self.s)
        w = (f - np.floor(f))[..., None]
        p = self.p[i0] * (1 - w) + self.p[i1] * w
        t = self.t[i0] * (1 - w) + self.t[i1] * w
        t /= np.linalg.norm(t, axis=-1, keepdims=True)
        nr = np.stack([-t[..., 1], t[..., 0]], -1)
        return p, t, nr

    def xy(self, s, n):
        p, _, nr = self.at(s)
        return p + np.asarray(n, float)[..., None] * nr

    # coordinate helpers
    def s_tilde(self, s):
        return np.where(s > self.L / 2, s - self.L, s)

    def sigma(self, s):
        return self.L / 2 - s

    def s_from_sigma(self, sg):
        return (self.L / 2 - np.asarray(sg, float)) % self.L

    def s_from_q(self, q, side):            # q = distance forward from the arm end; side +1 right, -1 left
        sa = self.s_end - np.asarray(q, float)
        return sa % self.L if side > 0 else (self.L - sa) % self.L


# ───────────────────────────── 2D helpers ──────────────────────────────────
def smooth_poly(g, r_open=2.0, r_close=2.0):
    g = g.buffer(r_close, quad_segs=16).buffer(-r_close, quad_segs=16)
    return g.buffer(-r_open, quad_segs=16).buffer(r_open, quad_segs=16)


def stadium_sd(u, v, uc, vc, L, H):
    r = H / 2
    du = np.maximum(np.abs(u - uc) - (L / 2 - r), 0.0)
    return np.hypot(du, v - vc) - r


def seg_dist(u, v, a, b):
    ax, ay = a
    bx, by = b
    dx, dy = bx - ax, by - ay
    t = np.clip(((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy), 0, 1)
    return np.hypot(u - ax - t * dx, v - ay - t * dy)


# ───────────────────────────── P1 profile ──────────────────────────────────
def zb_p1(sa):
    z = -22.0 + 8.0 * smoothstep(34, 57, sa)          # -22 under the pupils -> -14 by X~55 (cheeks)
    z = z + 2.0 * smoothstep(57, 92, sa)              # -> -12 across the side shield
    z = z + 26.0 * smoothstep(97, 124, sa)            # side shield sweeps up into the arm (Z +14)
    return z


def notch_poly():
    half, apex_top, r = 16.0, 3.0, 5.0
    h = apex_top - (-22.0)
    ang = math.atan2(half, h + 0.0)
    tip = apex_top - r + r / math.sin(ang)
    k = (tip - (-30.0)) / (tip - (-22.0))
    tri = Polygon([(-half * k, -30.0), (half * k, -30.0), (0.0, tip)])
    return tri.buffer(-r, quad_segs=32).buffer(r, quad_segs=32)


class Design:
    def __init__(self, voxel=0.25):
        t0 = time.time()
        self.h = voxel
        R = self.R = Ring()
        L = R.L
        self.sm = R.s_end                       # arm-end arc length (each side)
        self.sig_mouth = L / 2 - R.s_end        # |sigma| of the receiver mouths
        # ── P1 elevation outline (s~, z)
        sa = np.linspace(0, R.s_end, 900)
        zb = zb_p1(sa)
        top = 32.0
        pts = [(-s, z) for s, z in zip(sa[::-1], zb[::-1])] + [(s, z) for s, z in zip(sa[1:], zb[1:])]
        pts += [(R.s_end, top), (-R.s_end, top)]
        E1 = Polygon(pts).buffer(0).difference(notch_poly())
        E1 = smooth_poly(E1, 2.0, 2.0)
        self.E1 = E1
        self.gE1 = Grid2D(E1, -R.s_end - 4, R.s_end + 4, -31, 36, h=0.1)
        # ── P2 / P3 elevation outlines (sigma, z)
        sm = self.sig_mouth
        self.sig_p2 = (-(sm + HOOK_Q[1]), SIG_E - TIP_GAP)
        self.sig_p3 = (SIG_E - RAIL_W, sm + HOOK_Q[1])
        sg = np.linspace(self.sig_p2[0], self.sig_p2[1], 600)
        zb2 = np.where(-sg >= sm - 1.5, HOOK_Z0, TG_Z0)
        self.E2 = smooth_poly(self._band_poly(sg, zb2, top), 1.5, 1.5)
        sg3 = np.linspace(self.sig_p3[0], self.sig_p3[1], 1200)
        zb3 = TG_Z0 - (TG_Z0 - RAIL_Z0) * (1 - smoothstep(23, 33, sg3))
        zb3 = np.where(sg3 >= sm - 1.5, HOOK_Z0, zb3)
        self.E3 = smooth_poly(self._band_poly(sg3, zb3, top), 1.5, 1.5)
        self.gE2 = Grid2D(self.E2, self.sig_p2[0] - 4, self.sig_p2[1] + 4, 5, 36, h=0.1)
        self.gE3 = Grid2D(self.E3, self.sig_p3[0] - 4, self.sig_p3[1] + 4, 5, 36, h=0.1)
        self.t_setup = time.time() - t0

    @staticmethod
    def _band_poly(sg, zb, top):
        # step outline (hook step is vertical in sigma: a plan face, prints fine)
        pts = []
        for i, (s, z) in enumerate(zip(sg, zb)):
            if i and z != zb[i - 1]:
                pts.append((s, zb[i - 1]))
            pts.append((s, z))
        pts += [(sg[-1], top), (sg[0], top)]
        return Polygon(pts).buffer(0)

    # ── thickness profiles ──
    def p1_thick(self, sa, z, dE):
        q = self.sm - sa
        hi = T_SHIELD + (T_PANEL - T_SHIELD) * smoothstep(80, 90, sa) + (T_ARM - T_PANEL) * smoothstep(104, 118, sa)
        lo = np.zeros_like(hi)
        wr = 1 - smoothstep(REC_Q1, REC_Q1 + 7.0, q)
        hi = hi + (REC_N[1] - hi) * wr
        lo = lo + REC_N[0] * wr
        zbrow = BROW_Z - 11.0 * (1 - smoothstep(8, 18, sa))
        wbz = smoothstep(zbrow - 1.0, zbrow + 0.5, z)
        ws = 1 - smoothstep(106, 116, sa)
        hi = hi + wbz * np.maximum(BROW_HI - hi, 0)
        lo = lo + wbz * ws * BROW_LO
        wbd = smoothstep(-4.0, -1.5, dE) * (1 - smoothstep(110, 118, sa))
        lo = lo - wbd * np.maximum(EDGE_T - (hi - lo), 0)
        return lo, hi

    def band_thick(self, part, sg):
        sm = self.sig_mouth
        a = np.abs(sg)
        if part == "P2":
            lo = np.full_like(sg, TG[0])
            hi = np.full_like(sg, TG[1])
            q = a - sm                          # left: q = |sigma| - sm  (q>0 inside the receiver)
        else:
            q = sg - sm
            wt = smoothstep(sm - 25.0, sm - 10.0, sg)      # band -> tongue
            lo = TG[0] * wt
            hi = T_BAND + (TG[1] - T_BAND) * wt
            wrl = 1 - smoothstep(SIG_E + 1.8, SIG_E + 3.4, sg)   # rail (incl. 1.8 closed-end wall)
            hi = hi + (RAIL_N[3] - hi) * wrl
            lo = lo * (1 - wrl)
        head = (q >= HOOK_Q[0]) & (q <= HOOK_Q[1])
        lo = np.where(head, HOOK_N[0], lo)
        hi = np.where(head, HOOK_N[1], hi)
        return lo, hi, q

    # ── fields (columns x Z) ──
    def field(self, part, s, n, Z):
        R = self.R
        s, n = s[:, None], n[:, None]
        z = Z[None, :]
        if part == "P1":
            st = R.s_tilde(s)
            sa = np.abs(st)
            dE = self.gE1(np.broadcast_to(st, (len(st), len(Z))), np.broadcast_to(z, (len(st), len(Z))))
            lo, hi = self.p1_thick(sa, z, dE)
            F = np.maximum(rq(dE, n - hi, R_EDGE), rq(dE, lo - n, R_EDGE))
            F = self._top(F, z, n, lo, hi)
            # camera: soft raised bezel + 45 deg conical window (in the brow rim)
            rho = np.hypot(st, z - CAM_Z)
            bez = np.maximum((rho - 7.6 + KS * (n - BROW_HI)) / S2, np.maximum(n - (BROW_HI + 0.6), BROW_HI - 1.0 - n))
            F = smin(F, bez, 0.8)
            fl = BROW_HI - CAM_D
            F = np.maximum(F, -np.maximum(rho - CAM_R - KS * (n - fl), fl - n))
            # front-lens / side-shield V-groove (0.6 deep, 90 deg)
            dl = seg_dist(sa, z, (80.0, 19.4), (85.5, -16.0))
            F = np.maximum(F, -(dl - (n - hi + 0.6)) / S2)
            # 3 louvres per side: sheared 45 deg (deeper = lower in print) -> no bridges
            dep = np.clip(hi - n, -1.0, 4.0)
            for zc in (-5.5, -1.5, 2.5):
                F = np.maximum(F, -stadium_sd(sa, z - KS * dep, 91.5, zc, 10.0, 1.6))
            # receiver pocket: SDF carve slightly undersize; exact walls by manifold boolean later
            q = self.sm - sa
            pk = self._pocket_sdf(q, n, z, shrink=0.15)
            F = np.maximum(F, -pk)
            return self._top(F, z, n, lo, hi)             # re-cut: blends must not rise above the bed plane
        sg = R.sigma(s)
        sg = np.where(sg < -R.L / 2 + 1, sg + R.L, sg)
        lo, hi, q = self.band_thick(part, sg)
        gE = self.gE2 if part == "P2" else self.gE3
        dE = gE(np.broadcast_to(sg, (len(sg), len(Z))), np.broadcast_to(z, (len(sg), len(Z))))
        fat = 0.1 if part == "P2" else 0.0                 # P2 outline is trimmed by its exact prism later
        F = np.maximum(rq(dE, n - hi - fat, R_EDGE), rq(dE, lo - fat - n, R_EDGE))
        F = self._top(F, z, n, lo - fat, hi + fat)
        if part == "P3":
            # haptic pod: 45 deg frustum, soft blend, 3 dimples in a triangle
            nb = T_BAND
            d = stadium_sd(sg, z, 0.0, POD["zc"], POD["L"], POD["H"])
            pod = np.maximum((d + KS * (n - nb)) / S2, np.maximum(n - (nb + POD["h"]), nb - 1.0 - n))
            F = smin(F, pod, 1.5)
            ntop = nb + POD["h"]
            for (u, v) in ((-10.0, 19.8), (-5.6, 19.8), (-7.8, 16.0)):
                r = np.hypot(sg - u, z - v)
                F = np.maximum(F, -np.maximum(r - 1.1 - KS * (n - ntop), ntop - 0.8 - n))
            # rail cavity: fully exact (manifold) incl. its 52 deg gabled roof - see build()
            F = self._top(F, z, n, lo, hi)
        return F

    def _pocket_sdf(self, q, n, z, shrink=0.0):
        c = shrink
        head = np.maximum(np.abs(q - 0.5 * sum(POCKET_Q)) - (0.5 * (POCKET_Q[1] - POCKET_Q[0]) - c),
                          np.abs(n - 0.5 * sum(POCKET_HEAD_N)) - (0.5 * (POCKET_HEAD_N[1] - POCKET_HEAD_N[0]) - c))
        neck = np.maximum(q - POCKET_Q[0] - 1.0,
                          np.abs(n - 0.5 * sum(POCKET_NECK_N)) - (0.5 * (POCKET_NECK_N[1] - POCKET_NECK_N[0]) - c))
        return np.maximum(np.minimum(head, neck), POCKET_Z0 + c - z)

    @staticmethod
    def _top(F, z, n, lo, hi):
        F = np.maximum(F, z - Z_TOP)
        F = np.maximum(F, (z - Z_TOP + CH + n - hi) / S2)
        return np.maximum(F, (z - Z_TOP + CH + lo - n) / S2)

    # ── meshing ──
    def bounds(self, part):
        if part == "P1":
            return (-97.0, 97.0), (Y_END - 10.0, Y_F + 8.0), (-24.0, Z_TOP + 0.6)
        R = self.R
        sg0, sg1 = self.sig_p2 if part == "P2" else self.sig_p3
        ss = R.s_from_sigma(np.linspace(sg0, sg1, 400))
        pts = np.concatenate([R.xy(ss, np.full_like(ss, -4.0)), R.xy(ss, np.full_like(ss, 14.0))])
        lo, hi = pts.min(0) - 3, pts.max(0) + 3
        return (lo[0], hi[0]), (lo[1], hi[1]), (RAIL_Z0 - 2.0 if part == "P3" else TG_Z0 - 2, Z_TOP + 0.6)

    def active(self, part, s, n):
        if part == "P1":
            sa = np.abs(self.R.s_tilde(s))
            return (n > -3.5) & (n < 12.5) & (sa < self.sm + 3)
        sg = self.R.sigma(s)
        sg = np.where(sg < -self.R.L / 2 + 1, sg + self.R.L, sg)
        a, b = self.sig_p2 if part == "P2" else self.sig_p3
        return (n > -3) & (n < 12) & (sg > a - 3) & (sg < b + 3)

    def mesh(self, part, slab=40, chunk=4000):
        from skimage.measure import marching_cubes
        h = self.h
        (x0, x1), (y0, y1), (z0, z1) = self.bounds(part)
        x0, y0, z0 = x0 + 0.3137 * h, y0 + 0.2719 * h, z0 + 0.1414 * h
        X = x0 + np.arange(int(math.ceil((x1 - x0) / h)) + 1) * h
        Y = y0 + np.arange(int(math.ceil((y1 - y0) / h)) + 1) * h
        Z = z0 + np.arange(int(math.ceil((z1 - z0) / h)) + 1) * h
        V, Fc, nv = [], [], 0
        for j0 in range(0, len(Y) - 1, slab):
            j1 = min(j0 + slab, len(Y) - 1)
            XX, YY = np.meshgrid(X, Y[j0:j1 + 1], indexing="ij")
            s, n = self.R.locate(XX, YY)
            act = self.active(part, s, n)
            vol = np.full(XX.shape + (len(Z),), 25.0, np.float32)
            ii, jj = np.nonzero(act)
            for k in range(0, len(ii), chunk):
                i, j = ii[k:k + chunk], jj[k:k + chunk]
                vol[i, j, :] = self.field(part, s[i, j], n[i, j], Z)
            vol[np.abs(vol) < 1e-3] = 1e-3
            if vol.min() >= 0:
                continue
            assert (vol[0] > 0).all() and (vol[-1] > 0).all() and (vol[:, :, 0] > 0).all() and (vol[:, :, -1] > 0).all(), \
                f"{part}: field touches the grid boundary"
            v, f, _, _ = marching_cubes(vol, 0.0, gradient_direction="ascent", allow_degenerate=False)
            v[:, 1] += j0
            V.append(v)
            Fc.append(f + nv)
            nv += len(v)
        v = np.concatenate(V) * h + np.array([x0, y0, z0])
        m = trimesh.Trimesh(v, np.concatenate(Fc), process=True)
        if m.volume < 0:
            m.invert()
        return m


# ───────────────────────────── exact solids (manifold3d) ─────────────────────
def mf(m):
    return m3.Manifold(m3.Mesh(vert_properties=np.asarray(m.vertices, np.float32),
                               tri_verts=np.asarray(m.faces, np.uint32)))


def tm(M):
    mesh = M.to_mesh()
    t = trimesh.Trimesh(np.asarray(mesh.vert_properties)[:, :3].astype(np.float64), np.asarray(mesh.tri_verts),
                        process=False)
    if not t.is_watertight:                      # manifold output is closed; only merge exact duplicates
        t.merge_vertices(digits_vertex=6)
    return t


def prism(poly, z0, z1):
    polys = poly.geoms if hasattr(poly, "geoms") else [poly]
    rings = []
    for p in polys:
        p = orient(p, 1.0)
        rings.append(np.asarray(p.exterior.coords)[:-1])
        rings += [np.asarray(r.coords)[:-1] for r in p.interiors]
    cs = m3.CrossSection(rings, m3.FillRule.Positive) if hasattr(m3, "FillRule") else m3.CrossSection(rings)
    return cs.extrude(z1 - z0).translate([0, 0, z0])


def ring_poly(R, s_of_u, u0, u1, n0, n1, du=0.2):
    """Plan polygon of the band region u in [u0,u1], n in [n0,n1] (u mapped to arc length by s_of_u)."""
    u = np.linspace(u0, u1, max(3, int(abs(u1 - u0) / du) + 1))
    s = s_of_u(u)
    a = R.xy(s, np.full_like(u, n0))
    b = R.xy(s, np.full_like(u, n1))
    return Polygon(np.concatenate([a, b[::-1]])).buffer(0)


def ring_shape(R, s_of_u, shape, du=0.2):
    """Map a shapely polygon given in (u, n) band coordinates to plan XY."""
    shape = shapely.segmentize(shape, du)

    def f(c):
        s = s_of_u(c[:, 0])
        return R.xy(s, c[:, 1])
    return shapely.transform(shape, f).buffer(0)


def hull_local(R, s_of_u, pts_unz):
    """Convex hull of points given as (u, n, z) in band coordinates."""
    p = np.asarray(pts_unz, float)
    xy = R.xy(s_of_u(p[:, 0]), p[:, 1])
    return m3.Manifold.hull_points(np.column_stack([xy, p[:, 2]]).astype(np.float64))


def frustum_pts(u0, u1, z0, z1, n0, h, top_inset):
    """Rectangle (u0..u1, z0..z1) at n0, shrunk by top_inset at n0+h -> 8 points (u, n, z)."""
    pts = []
    for (n, k) in ((n0, 0.0), (n0 + h, top_inset)):
        for u in (u0 + k, u1 - k):
            for z in (z0 + k, z1 - k):
                pts.append((u, n, z))
    return pts


def tooth_pts(sign_u, w_tip, n_base):
    """Ratchet tooth on the outer prong (ramp toward the tip, vertical catch face); u = tip + sign*w."""
    t = TOOTH
    z0, z1 = t["z"]
    pts = []
    for w, n, k in ((t["w0"], n_base - 0.2, 0.0), (t["w2"], n_base - 0.2, 0.0),
                    (t["w1"], n_base + t["h"], 1.0), (t["w2"], n_base + t["h"], 1.0)):
        for z in (z0 + k, z1 - k):
            pts.append((w_tip + sign_u * w, n, z))
    pts += [(w_tip + sign_u * t["w2"], n_base - 0.2, z) for z in (z0, z1)]
    return pts


def text_geom(text, cap, length=None):
    from matplotlib.font_manager import FontProperties
    from matplotlib.textpath import TextPath
    fp = FontProperties(family="DejaVu Sans", weight="bold")
    tp = TextPath((0, 0), text, size=10.0, prop=fp)
    polys = [Polygon(p).buffer(0) for p in tp.to_polygons() if len(p) >= 3]
    g = reduce(lambda a, b: a.symmetric_difference(b), polys)
    capH = TextPath((0, 0), "H", size=10.0, prop=fp).get_extents().height
    k = cap / capH
    g = shapely.affinity.scale(g, k, k, origin=(0, 0))
    x0, y0, x1, y1 = g.bounds
    if length and (x1 - x0) > length:
        sx = length / (x1 - x0)
        g = shapely.affinity.scale(g, sx, 1.0, origin=(0, 0))
        x0, y0, x1, y1 = g.bounds
    return shapely.affinity.translate(g, -(x0 + x1) / 2, -(y0 + y1) / 2)


def stroke_min(g, step=0.02):
    """Largest stroke width w such that every glyph component survives an inward offset of w/2."""
    comps = list(g.geoms) if hasattr(g, "geoms") else [g]
    w = 0.2
    while w < 3:
        if any(c.buffer(-(w + step) / 2).is_empty for c in comps):
            return round(w, 2)
        w += step
    return w


def deboss_on_plane(origin, u_dir, v_dir, w_dir, shape2d, depth):
    """Sheared deboss solid: cross-section at depth d is shape2d shifted +d along v (deeper = lower in print).

    u_dir/v_dir span the face, w_dir = outward normal. Returns a Manifold to subtract.
    """
    over = 1.0
    cs = m3.CrossSection([np.asarray(orient(p, 1.0).exterior.coords)[:-1] for p in _polys(shape2d)] +
                         [np.asarray(r.coords)[:-1] for p in _polys(shape2d) for r in p.interiors])
    body = cs.extrude(depth + over)                      # local z' in [0, depth+over]
    # local (u, v, z') -> world: w = z' - depth ; v_actual = v + (depth - z')
    M = np.zeros((3, 4))
    u, v, w = (np.asarray(a, float) for a in (u_dir, v_dir, w_dir))
    M[:, 0] = u
    M[:, 1] = v
    M[:, 2] = w - v
    M[:, 3] = np.asarray(origin, float) + v * depth - w * depth
    return body.transform(M)


def _polys(g):
    return list(g.geoms) if hasattr(g, "geoms") else [g]


# ───────────────────────────── build ────────────────────────────────────────
def build(D: Design, log=print):
    R = D.R
    t0 = time.time()
    raw = {}
    for p in ("P1", "P2", "P3"):
        raw[p] = D.mesh(p)
        log(f"   {p} MC {time.time() - t0:.1f}s  faces={len(raw[p].faces)} watertight={raw[p].is_watertight}")
    M = {k: mf(v) for k, v in raw.items()}
    for k, v in M.items():
        assert v.status() == m3.Error.NoError, (k, v.status())
    sm = D.sig_mouth
    ZB, ZT = -40.0, Z_TOP + 5.0
    feats = {}

    # ── P1: exact receiver pockets + friction-nub dimples, eye windows, logo
    cut = []
    for side in (1, -1):
        sq = (lambda u, sd=side: R.s_from_q(u, sd))
        pk = unary_union([
            ring_poly(R, sq, POCKET_Q[0], POCKET_Q[1], *POCKET_HEAD_N),
            ring_poly(R, sq, -4.0, POCKET_Q[0] + 0.5, *POCKET_NECK_N)])
        cut.append(prism(pk, POCKET_Z0, ZT))
        qc = 0.5 * (HOOK_Q[0] + HOOK_Q[1])
        # dimple = nub (on hook outer face) grown by CL
        nb = HOOK_N[1] + CL
        cut.append(hull_local(R, sq, frustum_pts(qc - 1.5 - CL, qc + 1.5 + CL, 19.5 - CL, 24.5 + CL,
                                                    nb - 0.2, NUB_H + 0.2, 1.05)))
    # eye windows (both arms) + PITCHIQ (right arm), sheared 45 deg, exact
    eye = vesica(EYE_Y[0] - EYE_Y[1], EYE_H)
    for side in (1, -1):
        s_c = arm_s_at_y(R, 0.5 * (EYE_Y[0] + EYE_Y[1]), side)
        o, u, v, w = arm_frame(R, s_c, side, n_face=T_ARM)
        cut.append(deboss_on_plane(o + v * 20.0, u, v, w, eye, EYE_D))
        # debossed pupil ring inside the eye window (0.6 mm, ring 0.9 wide)
        ring2 = Point(0, 0).buffer(2.2, quad_segs=24).difference(Point(0, 0).buffer(1.3, quad_segs=24))
        cut.append(deboss_on_plane(o + v * 20.0 - w * EYE_D, u, v, w, ring2, 0.6))
    s_c = arm_s_at_y(R, 0.5 * (LOGO_Y[0] + LOGO_Y[1]), 1)
    o, u, v, w = arm_frame(R, s_c, 1, n_face=T_ARM)
    txt = text_geom(LOGO, LOGO_CAP, length=abs(LOGO_Y[1] - LOGO_Y[0]))
    feats["logo_stroke_min_mm"] = stroke_min(txt)
    feats["logo_len_mm"] = round(txt.bounds[2] - txt.bounds[0], 2)
    feats["logo_cap_mm"] = round(txt.bounds[3] - txt.bounds[1], 2)
    cut.append(deboss_on_plane(o + v * 20.0, u, v, w, txt, DEBOSS))
    M["P1"] = M["P1"] - m3.Manifold.batch_boolean(cut, m3.OpType.Add)

    # ── P2 / P3 tongue ends (exact outline prisms), hooks, nubs, slit, tooth
    def hook_outline(side):
        sq = (lambda u, sd=side: R.s_from_q(u, sd))
        head = shapely.affinity.scale(sbox(HOOK_Q[0], HOOK_N[0], HOOK_Q[1], HOOK_N[1]), 1, 1)
        head = head.buffer(-0.6, join_style=1).buffer(0.6, quad_segs=8)   # R0.6 vertical corners
        neck = sbox(-30.0, TG[0], HOOK_Q[0] + 0.5, TG[1])
        return ring_shape(R, sq, unary_union([head, neck]))

    # P2 = exact tongue outline (whole length) ∩ SDF body
    s2 = lambda u: R.s_from_sigma(u)          # noqa: E731
    p2_band = ring_poly(R, s2, D.sig_p2[0] + HOOK_Q[1] + 2.0, D.sig_p2[1] + 0.5, TG[0], TG[1])
    p2_plan = unary_union([p2_band, hook_outline(-1)])
    M["P2"] = M["P2"] ^ prism(p2_plan, ZB, ZT)
    for side, part in ((-1, "P2"), (1, "P3")):
        sq = (lambda u, sd=side: R.s_from_q(u, sd))
        qc = 0.5 * (HOOK_Q[0] + HOOK_Q[1])
        nub = hull_local(R, sq, frustum_pts(qc - 1.5, qc + 1.5, 19.5, 24.5, HOOK_N[1] - 0.2, NUB_H + 0.2, 1.05))
        M[part] = M[part] + nub
    # P3 front: trim the tongue/hook to the exact outline where it enters the receiver
    clip3 = hook_outline(1).union(ring_poly(R, lambda u: R.s_from_q(u, 1), -30.0, -3.0, -5.0, 15.0))
    keep3 = ring_poly(R, lambda u: R.s_from_sigma(u), D.sig_p3[0] - 2, sm - 3.0, -5.0, 15.0)
    M["P3"] = M["P3"] ^ prism(unary_union([clip3, keep3]), ZB, ZT)
    # rear fork slit + tooth (P2), front fork not needed (drop-in hook)
    tip = D.sig_p2[1]                                     # sigma of the rear tip
    slit = sbox(tip - SLIT_L, SLIT_N[0], tip + 2.0, SLIT_N[1])
    slit = unary_union([slit, Point(tip - SLIT_L, 0.5 * sum(SLIT_N)).buffer(0.5 * (SLIT_N[1] - SLIT_N[0]), quad_segs=16)])
    M["P2"] = M["P2"] - prism(ring_shape(R, s2, slit), ZB, ZT)
    M["P2"] = M["P2"] + hull_local(R, s2, tooth_pts(-1.0, tip, TG[1]))
    # P3 rail: exact cavity walls + 13 windows (V-bottom = 45 deg roof in print)
    cuts3 = rail_cavity(R, s2)
    for k in range(N_POS):
        tip_k = TIP_GAP + PITCH * (N_POS - 1 - k)
        a, b = tip_k + WIN["w0"], tip_k + WIN["w1"]
        wc = 0.5 * (a + b)
        za, zb = WIN["z"]
        hexa = [(a, za), (a, zb), (b, zb), (b, za), (wc, za - WIN["v"])]
        pts = [(SIG_E - w, n, z) for (w, z) in hexa for n in (RAIL_N[2] - 0.3, RAIL_N[3] + 0.6)]
        cuts3.append(hull_local(R, s2, pts))
    M["P3"] = M["P3"] - m3.Manifold.batch_boolean(cuts3, m3.OpType.Add)
    out = {}
    for k, v in M.items():
        assert v.status() == m3.Error.NoError, (k, v.status())
        out[k] = tm(v)
        log(f"   {k} exact ops done: watertight={out[k].is_watertight} bodies={out[k].body_count} vol={out[k].volume:.0f}")
    return out, M, feats


def rail_cavity(R, s2, seg=2.0):
    """Exact rail cavity: pentagon (n, z) section with a KS-sloped gable roof (print orientation), swept along G
    as overlapping convex segments (chord error < 0.01 mm on R84)."""
    n0, n1 = RAIL_N[1], RAIL_N[2]
    nm, hw = 0.5 * (n0 + n1), 0.5 * (n1 - n0)
    zf = TG_Z0 - CL
    sec = [(n0, Z_TOP + 5), (n1, Z_TOP + 5), (n1, zf), (nm, zf - KS * hw), (n0, zf)]
    u = np.arange(SIG_E - RAIL_W - 3.0, SIG_E + 1e-6, seg)
    if u[-1] < SIG_E:
        u = np.append(u, SIG_E)
    out = []
    for a, b in zip(u[:-1], u[1:]):
        out.append(hull_local(R, s2, [(uu, n, z) for uu in (a, min(b + 0.05, SIG_E)) for (n, z) in sec]))
    return out


def vesica(L, H):
    Rr = ((L / 2) ** 2 + (H / 2) ** 2) / H
    c = Rr - H / 2
    return Point(0, c).buffer(Rr, quad_segs=64).intersection(Point(0, -c).buffer(Rr, quad_segs=64))


def arm_s_at_y(R, y, side):
    right = (R.s < R.L / 2) & (R.p[:, 0] > 0) & (R.s > 90) & (R.s < R.s_end + 5)
    i = np.nonzero(right)[0]
    j = i[np.argmin(np.abs(R.p[i, 1] - y))]
    s = float(R.s[j])
    return s if side > 0 else R.L - s


def arm_frame(R, s, side, n_face):
    p, t, nr = R.at(s)
    w = np.array([nr[0], nr[1], 0.0])
    tt = np.array([t[0], t[1], 0.0])
    u = -tt if side > 0 else tt            # text / window u-axis reads toward the front from outside
    if side < 0:
        u = tt
    v = np.array([0, 0, 1.0])
    o = np.array([p[0], p[1], 0.0]) + w * n_face
    return o, u, v, w


# ───────────────────────────── print orientation + gates ─────────────────────
BED = (250.0, 210.0)
BRIM = 6.0


def print_orient(m):
    """Upside-down on the Z=+26 top edge, then rotated in XY to fit the bed with brim (best margin)."""
    mm = m.copy()
    mm.apply_transform(trimesh.transformations.rotation_matrix(math.pi, [0, 1, 0]))
    lo, hi = mm.bounds
    mm.apply_translation([0, 0, -lo[2]])
    best = None
    v = mm.vertices[:, :2]
    from scipy.spatial import ConvexHull
    hv = v[ConvexHull(v).vertices]
    for a in np.radians(np.arange(0, 180, 1.0)):
        c, s = math.cos(a), math.sin(a)
        r = hv @ np.array([[c, s], [-s, c]])
        ext = r.max(0) - r.min(0)
        margin = min(BED[0] - 2 * BRIM - ext[0], BED[1] - 2 * BRIM - ext[1])
        if best is None or margin > best[0]:
            best = (margin, a, ext)
    a = best[1]
    mm.apply_transform(trimesh.transformations.rotation_matrix(a, [0, 0, 1]))
    lo, hi = mm.bounds
    mm.apply_translation([-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]])
    return mm, math.degrees(a)


def overhang(mp, deg_from_vertical=50.0, bed_tol=CH + 0.25):
    n = mp.face_normals
    c = mp.triangles_center
    lim = -math.cos(math.radians(90 - deg_from_vertical))       # normal within 40 deg of straight down
    sel = (n[:, 2] < lim) & (c[:, 2] > bed_tol)
    return float(mp.area_faces[sel].sum()), sel


def ellipse_pts(a, b, yc, n=4000):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return np.column_stack([a * np.sin(t), yc + b * np.cos(t)])


def plan_clear(points_xy, a, b, yc):
    """signed plan distance of points to the head ellipse (+ outside)."""
    E = ellipse_pts(a, b, yc)
    d, _ = cKDTree(E).query(points_xy)
    inside = ((points_xy[:, 0] / a) ** 2 + ((points_xy[:, 1] - yc) / b) ** 2) < 1
    return np.where(inside, -d, d)


def ell_perim(a, b):
    h = ((a - b) / (a + b)) ** 2
    return math.pi * (a + b) * (1 + 3 * h / (10 + math.sqrt(4 - 3 * h)))


def head(C):
    """Head plan ellipse for brow-plane circumference C, scaled from the design headform, glabella fixed at Y=+12."""
    C0 = ell_perim(78, 100)
    k = C / C0
    a, b = 78 * k, 100 * k
    return a, b, 12.0 - b


def fit_check(D, meshes):
    R = D.R
    res = {}
    P1 = meshes["P1"]
    # cornea / glabella
    loc, ri, _ = P1.ray.intersects_location([[32, 0, 0], [-32, 0, 0], [0, 12, 18]], [[0, 1, 0]] * 3)
    dmin = {}
    for p, r in zip(loc, ri):
        o = [[32, 0, 0], [-32, 0, 0], [0, 12, 18]][r]
        d = float(np.linalg.norm(p - o))
        dmin[r] = min(dmin.get(r, 1e9), d)
    _, dg, _ = trimesh.proximity.closest_point(P1, [[0, 12, 18]])
    res["cornea_to_shield_mm"] = [round(dmin[0], 2), round(dmin[1], 2)]
    res["glabella_to_shield_mm"] = round(min(dmin[2], float(dg[0])), 2)
    # temples / band vs heads
    a, b, yc = head(ell_perim(78, 100))
    v = P1.vertices
    sel = (v[:, 2] > 9) & (v[:, 1] < -10)
    res["temple_clear_P1_nominal_mm"] = round(float(plan_clear(v[sel, :2], a, b, yc).min()), 2)
    for C in (540, 600):
        aa, bb, yy = head(C)
        res[f"temple_clear_P1_head{C}_mm"] = round(float(plan_clear(v[sel, :2], aa, bb, yy).min()), 2)
    # ear-top line Z=0 at Y -80..-110 (all parts)
    zmin = min(float(m.vertices[(m.vertices[:, 1] < -80) & (m.vertices[:, 1] > -110) & (np.abs(m.vertices[:, 0]) > 50), 2].min())
               for m in meshes.values() if ((m.vertices[:, 1] < -80) & (m.vertices[:, 1] > -110)).any())
    res["ear_top_clearance_mm"] = round(zmin, 2)
    # adjustment model: band from arm end to arm end = printed back arc scaled in Y about Y_END
    s_ends = np.array([R.s_end, R.L - R.s_end])
    ss = np.linspace(R.s_end, R.L - R.s_end, 4000)
    back = R.p[np.clip((ss / R.ds).astype(int), 0, len(R.p) - 1)]
    y0b = back[:, 1].min()

    def band(k_s):
        b2 = back.copy()
        b2[:, 1] = Y_END + (b2[:, 1] - Y_END) * k_s
        return b2

    def blen(k_s):
        b2 = band(k_s)
        return float(np.linalg.norm(np.diff(b2, axis=0), axis=1).sum())

    L0 = blen(1.0)
    rows = []
    for C in (540, 550, 562.3, 570, 580, 590, 600):
        aa, bb, yy = head(C)
        y_need = yy - bb - 0.5
        k_s = (y_need - Y_END) / (y0b - Y_END)
        dL = blen(k_s) - L0
        pos = (N_POS - 1) - dL / PITCH
        cl = float(plan_clear(band(k_s), aa, bb, yy).min())
        rows.append(dict(head_C=C, band_extra_mm=round(dL, 1), detent_position=round(pos, 2),
                         in_range=bool(-0.5 <= pos <= N_POS - 1 + 0.5), min_band_clear_mm=round(cl, 2)))
    res["sizing"] = rows

    def C_for(dL):
        lo, hi = 480.0, 680.0
        for _ in range(60):
            mid = 0.5 * (lo + hi)
            aa, bb, yy = head(mid)
            k_s = ((yy - bb - 0.5) - Y_END) / (y0b - Y_END)
            if blen(k_s) - L0 < dL:
                lo = mid
            else:
                hi = mid
        return 0.5 * (lo + hi)

    travel = PITCH * (N_POS - 1)
    res["adjust"] = dict(positions=N_POS, pitch_mm=PITCH, travel_mm=travel,
                         ring_inner_perimeter_min_mm=round(R.L, 1), ring_inner_perimeter_max_mm=round(R.L + travel, 1),
                         head_circumference_min_setting_mm=round(C_for(0.0), 1),
                         head_circumference_max_setting_mm=round(C_for(travel), 1))
    return res


def gate(D, meshes, M, feats):
    import build as B
    res = dict(variant=NAME, rev="0.3", caption=CAPTION, method=__doc__.split("\n\n")[1].replace("\n", " "),
               parts={}, interference_mm3={}, min_gap_mm={})
    oriented = {}
    for k, m in meshes.items():
        mp, ang = print_orient(m)
        oriented[k] = mp
        ext = mp.extents
        oh, _ = overhang(mp)
        ws = B.wall_samples(m, n=3000)
        row = dict(watertight=bool(m.is_watertight), winding_consistent=bool(m.is_winding_consistent),
                   bodies=int(m.body_count), volume_mm3=round(float(m.volume), 1),
                   bbox_print_mm=[round(float(e), 1) for e in ext], bed_rotation_deg=round(ang, 1),
                   fits_250x210_with_6mm_brim=bool(ext[0] + 2 * BRIM <= BED[0] and ext[1] + 2 * BRIM <= BED[1]),
                   fits_220x220=bool(ext[0] <= 220 and ext[1] <= 220), z_le_200=bool(ext[2] <= 200),
                   fits_180x180=bool(ext[0] <= 180 and ext[1] <= 180),
                   overhang_area_mm2=round(oh, 1),
                   wall=dict((kk, round(vv, 2) if isinstance(vv, float) else vv) for kk, vv in (ws or {}).items()))
        res["parts"][k] = row
    names = list(M)
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            res["interference_mm3"][f"{a}~{b}"] = round(float((M[a] ^ M[b]).volume()), 4)
            res["min_gap_mm"][f"{a}~{b}"] = round(float(M[a].min_gap(M[b], 3.0)), 3)
    res["joints"] = dict(
        front="vertical drop-in T-hook (P2/P3 -> P1), friction nub", clearance_per_side_mm=CL,
        hook_shoulder_bearing_mm=[round(TG[0] - HOOK_N[0], 2), round(HOOK_N[1] - TG[1], 2)],
        nub_engagement_mm=round(NUB_H - CL, 2),
        rear="U-rail on P3, ratchet tooth on a 1.8 mm spring prong of P2 (plan slit, 22 mm)",
        rail_clearance_per_side_mm=CL, detent_engagement_mm=round(TOOTH["h"] - CL, 2),
        prong_deflection_needed_mm=round(TOOTH["h"] - CL, 2), slit_mm=round(SLIT_N[1] - SLIT_N[0], 2),
        prong_strain_pct=round(1.5 * 1.8 * (TOOTH["h"] - CL) / SLIT_L ** 2 * 100, 2),
        positions=N_POS, pitch_mm=PITCH, rear_stack_mm=RAIL_N[3])
    res["features"] = feats
    res["fit"] = fit_check(D, meshes)
    f = res["fit"]
    P = res["parts"]
    g = dict(
        watertight_single_body=all(r["watertight"] and r["bodies"] == 1 and r["volume_mm3"] > 0 for r in P.values()),
        bed_250x210_brim=all(r["fits_250x210_with_6mm_brim"] and r["bbox_print_mm"][2] <= 200 for r in P.values()),
        interference_zero=all(v < 1e-3 for v in res["interference_mm3"].values()),
        min_gap_ge_0p25=all(v >= 0.25 or v > 2.9 for v in res["min_gap_mm"].values()),
        wall_p5_ge_1p6=all((r["wall"].get("p5") or 0) >= 1.6 for r in P.values()),
        overhang_P2_P3_le_5mm2=P["P2"]["overhang_area_mm2"] <= 5 and P["P3"]["overhang_area_mm2"] <= 5,
        overhang_P1_le_300mm2_bridges=P["P1"]["overhang_area_mm2"] <= 300,
        cornea_ge_12=min(f["cornea_to_shield_mm"]) >= 12, glabella_ge_4=f["glabella_to_shield_mm"] >= 4,
        temples_ge_4=f["temple_clear_P1_nominal_mm"] >= 4, ear_top_ge_8=f["ear_top_clearance_mm"] >= 8,
        sizes_540_600_in_range=all(r["in_range"] for r in f["sizing"] if r["head_C"] in (540, 600)),
        logo_stroke_ge_0p7=feats["logo_stroke_min_mm"] >= 0.7,
        detent_engagement_ge_0p6=res["joints"]["detent_engagement_mm"] >= 0.6,
    )
    res["gates"] = g
    res["pass"] = all(g.values())
    return res, oriented



# ───────────────────────────── PRINT_ORDER.md ────────────────────────────────
FLOW = 7.0          # mm3/s effective, PrusaSlicer 0.20mm SPEED on MK3.5 (input shaper), thin-wall parts, incl. travel
RHO = {"PLA": 1.24, "PETG": 1.27}


def estimate(vol, extra_min):
    return vol / FLOW / 60 + extra_min


def export_step(meshes, path, budget={"P1": 30_000, "P2": 6_000, "P3": 12_000}):
    """Faceted assembly STEP (sewn planar solids from decimated meshes), assembly coordinates."""
    import tempfile
    from build123d import Compound, Solid, export_step as _exp
    from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeSolid, BRepBuilderAPI_Sewing
    from OCP.StlAPI import StlAPI_Reader
    from OCP.TopAbs import TopAbs_SHELL
    from OCP.TopExp import TopExp_Explorer
    from OCP.TopoDS import TopoDS, TopoDS_Shape
    from soft import decimate
    kids = []
    for k, m in meshes.items():
        mm = decimate(m, budget[k])
        with tempfile.TemporaryDirectory() as td:
            p = Path(td) / f"{k}.stl"
            mm.export(p)
            sh = TopoDS_Shape()
            StlAPI_Reader().Read(sh, str(p))
        sew = BRepBuilderAPI_Sewing(1e-4)
        sew.Add(sh)
        sew.Perform()
        sh = sew.SewedShape()
        ex = TopExp_Explorer(sh, TopAbs_SHELL)
        shell = (getattr(TopoDS, "Shell_s", None) or TopoDS.Shell)(ex.Current())
        s = Solid(BRepBuilderAPI_MakeSolid(shell).Solid())
        s.label = k
        kids.append(s)
    asm = Compound(children=kids)
    asm.label = "PitchIQ_PitchShield_rev0.3"
    _exp(asm, path, write_pcurves=False)


def write_print_order(out, res):
    P, f, j = res["parts"], res["fit"], res["joints"]
    t = {k: estimate(P[k]["volume_mm3"], e) for k, e in (("P1", 10), ("P2", 5), ("P3", 6))}
    g = {k: P[k]["volume_mm3"] / 1000 * RHO["PLA"] for k in P}
    rows = "\n".join(f"| {r['head_C']:.0f} | {r['detent_position']:.1f} | {'yes' if r['in_range'] else 'NO'} |"
                     for r in f["sizing"])
    pp = lambda k: f"{P[k]['bbox_print_mm'][0]:.0f} x {P[k]['bbox_print_mm'][1]:.0f} x {P[k]['bbox_print_mm'][2]:.0f} mm"  # noqa: E731
    L = f"""# PRINT ORDER — PitchIQ **PitchShield** (Rev-0.3, 3 printers)

> **Unvalidated display prototype — not eye protection.** Demo-day wearable mock-up; not tested to any standard.

Generated by `hardware/glasses/shield.py` (gates: `gates.json`, all **PASS**). Printer: Original Prusa **MK3.5 / MK3.5S**,
0.4 mm nozzle, bed 250 x 210 x 220. Every part prints **upside-down on its flat top edge** (the Z=+26 plane, 4.5 mm
brow rim / arm tops / band tops), **no supports anywhere**. Every bed edge has a 0.4 x 45° elephant-foot chamfer.

## Common settings (PrusaSlicer, "0.20mm SPEED @MK3.5")
- Layer **0.20 mm**, first layer 0.20 mm, extrusion width 0.45 mm, **4 perimeters**, top/bottom 5/4,
  infill **15 % gyroid**, seam aligned (rear), **supports: none** (check "Supports: none" — the slicer may offer them for
  the two receiver-pocket floors on P1; they are ≤ 8 mm bridges and print clean without).
- **Brim 6 mm** on all three (outer + inner brim, brim gap 0.2 mm); the bands are tall thin curved walls.
- Fan: PLA 100 % from layer 3; bridges 100 %.
- Arrange: keep the rotation in the STL (already rotated to fit 250 x 210 with the brim; just "Arrange" off).

| Printer | File | Material / colour | Nozzle / bed | Print bbox (X x Y x Z) | Est. time* | Est. filament* |
|---|---|---|---|---|---|---|
| **#1** | `P1_front.stl` | matte **black PLA** (or translucent smoke/black **PETG**, below) | PLA 215 / 60 °C | {pp('P1')} | **~{t['P1']/60:.1f} h** | {g['P1']:.0f} g |
| **#2** | `P2_back_left.stl` | matte **black or white PLA** | 215 / 60 °C | {pp('P2')} | **~{t['P2']:.0f} min** | {g['P2']:.0f} g |
| **#3** | `P3_back_right.stl` | matte **white or black PLA** (lime accent: optional colour change, see below) | 215 / 60 °C | {pp('P3')} | **~{t['P3']:.0f} min** | {g['P3']:.0f} g |

\\*Volume-based estimate, NOT a slicer result: solid volume / {FLOW:.0f} mm³/s + heat-up, first layer and brim
(P1 {P['P1']['volume_mm3']/1000:.1f} cm³, P2 {P['P2']['volume_mm3']/1000:.1f} cm³, P3 {P['P3']['volume_mm3']/1000:.1f} cm³; grams at
PLA 1.24 g/cm³, solid — real grams are a little lower with 15 % infill in the 4.5 mm arms). Slice to confirm; all are well
inside the P1 ≤ 3 h / P2, P3 ≤ 2 h budget.

**P1 in PETG (translucent smoke):** 240 °C nozzle, 85 °C bed, part cooling 30–50 %, bridges 50 %, **textured PEI sheet,
no glue stick** (do not print PETG on the smooth sheet without a release agent). Slow outer perimeter to 40 mm/s for
clarity. Same orientation, same 6 mm brim.

**Lime accent (optional, colour change only):** simplest is P2 entirely in lime PLA (it shows as the strap tail on the
left). Or on P3 add a filament change (M600) at print Z = 12.2 mm: everything above it (the band's lower edge when worn,
the lower part of the pod and the rail floor) prints lime. No extra parts.

## Orientation per part (already applied in the STLs)
- **P1 front**: brow rim + arm tops on the bed, shield hangs upward, nose notch opens at the top of the print.
  Bed footprint = 4.5 mm brow rim and 4.5 mm arms (0.4 chamfer → ~3.7 mm contact) + 6 mm brim. Only bridges: the two
  receiver-pocket floors (≤ 7.8 mm span). Louvres, camera window, eye windows and the PITCHIQ deboss are sheared 45°/52°
  so they are self-supporting.
- **P2 back-left**: band top edge on the bed (12 mm tall, 4.5 mm thick tongue). Zero overhang.
- **P3 back-right**: band/rail/pod top edges on the bed. Rail roof is a 52° gable; pod flanks 52°. Zero overhang.

## Gate summary (from gates.json)
| gate | P1 | P2 | P3 |
|---|---|---|---|
| watertight, 1 body | {P['P1']['watertight']} / {P['P1']['bodies']} | {P['P2']['watertight']} / {P['P2']['bodies']} | {P['P3']['watertight']} / {P['P3']['bodies']} |
| overhang > 50° from vertical, off-bed (mm²) | {P['P1']['overhang_area_mm2']} (pocket-floor bridges) | {P['P2']['overhang_area_mm2']} | {P['P3']['overhang_area_mm2']} |
| sampled wall p5 / median (mm) | {P['P1']['wall']['p5']} / {P['P1']['wall']['median']} | {P['P2']['wall']['p5']} / {P['P2']['wall']['median']} | {P['P3']['wall']['p5']} / {P['P3']['wall']['median']} |
| fits 250 x 210 incl. 6 mm brim | {P['P1']['fits_250x210_with_6mm_brim']} | {P['P2']['fits_250x210_with_6mm_brim']} | {P['P3']['fits_250x210_with_6mm_brim']} |
| fits 180 x 180 | {P['P1']['fits_180x180']} | {P['P2']['fits_180x180']} | {P['P3']['fits_180x180']} |

Assembled interference: {res['interference_mm3']} mm³; min gaps {res['min_gap_mm']} mm.
Fit (design headform 156 x 200, brow plane): cornea → shield **{f['cornea_to_shield_mm'][0]} mm**, glabella → brow rim
**{f['glabella_to_shield_mm']} mm**, temples **{f['temple_clear_P1_nominal_mm']} mm** (600 mm head: {f['temple_clear_P1_head600_mm']} mm → the arms
flex out ~1 mm), ear-top line → lowest band edge **+{f['ear_top_clearance_mm']} mm**.

## Assembly (no glue, no tools)
1. Snap off the brims; run a fingernail along the receiver pockets and the P3 rail mouth to clear any brim/stringing.
2. **P2 into P3 (rear buckle):** hold P3 with the pod facing you. Push P2's **slotted tail** (spring prong with the small
   saw-tooth facing OUT) into the open end of P3's **rail** (the slotted channel left of the pod), sliding toward the pod.
   It clicks into the first window. Do this before closing the ring.
3. **Right side:** with the frame the right way up, lower P3's **front T-hook** straight down into the right arm's
   receiver pocket (the open slot at the arm end) until the top edges are flush; the friction nub clicks.
4. **Left side:** lower P2's front T-hook into the left receiver the same way. The ring is now closed. Headband tension
   pulls the T-hooks against solid shoulders ({j['hook_shoulder_bearing_mm']} mm bearing each side), so they cannot pull out sideways.

## Sizing (13 positions, 5 mm pitch, {j['positions'] * 0 + 60:.0f} mm travel)
- **Tighten:** push P2's tail further into the rail toward the pod — it ratchets one click per 5 mm. Position 12 (tail
  touching the rail end-stop) is the tightest; that is how the parts are printed (fits ≈ {f['adjust']['head_circumference_min_setting_mm']:.0f} mm heads).
- **Loosen:** press the visible saw-tooth through its window with a fingernail and pull P2 back. The tooth has a
  vertical catch face, so headband tension can never loosen it while worn; the tail can't leave the rail unless you
  press the tooth at the last window on purpose.
- Fit check: the brow rim must not touch the forehead (≥ 4 mm gap); the band rests on the back of the head.

| head circumference at brow (mm) | buckle position (0 loosest … 12 tightest) | in range |
|---|---|---|
{rows}

Range achieved: heads **{f['adjust']['head_circumference_min_setting_mm']:.0f} – {f['adjust']['head_circumference_max_setting_mm']:.0f} mm** (ring inner perimeter
{f['adjust']['ring_inner_perimeter_min_mm']:.0f} → {f['adjust']['ring_inner_perimeter_max_mm']:.0f} mm). For heads below ~545 mm, or if the frame
sits too far off the face, stick **3 mm EVA foam pads** on the inner face of the brow rim (centre, 30 x 10 mm) and inside the
back band behind the pod.

## Joint data
- Front: vertical drop-in T-hook, **{j['clearance_per_side_mm']} mm/side** clearance, positive bottom stop (pocket floor),
  friction nub engagement {j['nub_engagement_mm']} mm.
- Rear: U-rail on P3 (stack {j['rear_stack_mm']} mm), tongue {j['rail_clearance_per_side_mm']} mm/side, ratchet tooth engagement
  **{j['detent_engagement_mm']} mm** on a 1.8 mm spring prong (22 mm plan slit, {j['slit_mm']} mm gap, strain {j['prong_strain_pct']} %),
  hard end-stop at position 12.

Unvalidated display prototype — not eye protection.
"""
    (Path(out) / "PRINT_ORDER.md").write_text(L, encoding="utf-8")

# ───────────────────────────── main ─────────────────────────────────────────
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--voxel", type=float, default=0.25)
    ap.add_argument("--no-render", action="store_true")
    ap.add_argument("--out", default=str(OUT))
    ap.add_argument("--doc-only", action="store_true", help="rewrite PRINT_ORDER.md from gates.json")
    a = ap.parse_args()
    if a.doc_only:
        r = json.loads((Path(a.out) / "gates.json").read_text())
        assert r["pass"]
        write_print_order(a.out, r)
        return 0
    t0 = time.time()
    D = Design(a.voxel)
    R = D.R
    print(f"ring L={R.L:.1f} s_end={R.s_end:.1f} s_tan={R.s_tan:.1f} sig_mouth={D.sig_mouth:.1f} "
          f"P2 sigma {D.sig_p2} P3 sigma {D.sig_p3}  setup {D.t_setup:.1f}s", flush=True)
    meshes, M, feats = build(D)
    res, oriented = gate(D, meshes, M, feats)
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    res["voxel_mm"] = a.voxel
    res["build_s"] = round(time.time() - t0, 1)
    (out / "gates.json").write_text(json.dumps(res, indent=1))
    print(json.dumps(res["gates"], indent=1), flush=True)
    print("parts:", json.dumps({k: {kk: v[kk] for kk in ("bbox_print_mm", "volume_mm3", "overhang_area_mm2", "wall")}
                                for k, v in res["parts"].items()}, indent=1))
    print("fit:", json.dumps(res["fit"], indent=1))
    print("gaps:", res["min_gap_mm"], "interf:", res["interference_mm3"])
    fn = {"P1": "P1_front.stl", "P2": "P2_back_left.stl", "P3": "P3_back_right.stl"}
    try:
        export_step(meshes, out / "assembly.step")
    except Exception as e:  # STEP is a convenience copy; STLs are the print files
        print("STEP export failed:", e)
    asm = out / "_assembly"
    asm.mkdir(exist_ok=True)
    for k, m in meshes.items():
        m.export(asm / fn[k])
    if res["pass"]:
        for k, mp in oriented.items():
            mp.export(out / fn[k])
        write_print_order(out, res)
        print(f"PASS - STLs + PRINT_ORDER.md written to {out}  ({time.time() - t0:.0f}s)")
    else:
        for k, mp in oriented.items():
            mp.export(out / ("FAILED_" + fn[k]))
        print("GATES FAILED - STLs NOT written as print files")
    if not a.no_render:
        import shield_render
        shield_render.render_all(out, res)
    return 0 if res["pass"] else 1


if __name__ == "__main__":
    sys.exit(main())
