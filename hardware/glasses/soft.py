"""Rev-0.2 "Rondo-Soft" — rounded-profile generator (called from build.py for specs with soft=True).

Unvalidated display prototype — not eye protection. Rounded, low-profile edges designed with contact
sports in mind; impact testing is next.

Why a different method from the Rev-0.1 range: post-hoc OCC fillets on the projected-outline frame left
open STL edges at 3-way fillet corners (Rev-0.1 debug, see build_pod_r). Rondo-Soft is built from
*rounded profiles* instead:
  * plate(2D outline, thickness, r_front, r_rear) — an exact rounded-corner distance field, i.e. every
    edge of the outline becomes a quarter-round of the given radius (Minkowski rounding);
  * smooth unions (frame↔arm root, boss) — only ADD material in concave corners;
  * rounded intersection for the rear-open rabbet / lip ends — exact radius for orthogonal faces;
  * plain cuts only for the internal lens slot, the Rx-post pocket and the tip puzzle-joint seam
    (mating / internal faces, flush when assembled).
The distance field is meshed with marching cubes (SOFT_VOXEL grid): a closed iso-surface of a bounded
field is watertight by construction. Frame coordinates are unrolled on the shield cylinder
(u = R·θ, z, ρ) so radii are true in-surface radii, and the lens is the same flat pattern wrapped.
"""
from __future__ import annotations

import json
import math
import sys
import time
from pathlib import Path

import numpy as np
import shapely
import trimesh
from scipy import ndimage
from shapely.geometry import LineString, Point, Polygon, box as sbox
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import params as P  # noqa: E402
import build as B  # noqa: E402

CAPTION = "unvalidated display prototype — not eye protection"


# ─────────────────────────────── field primitives ────────────────────────
def rq(a, b, r):
    """Exact SDF of {a≤0}∩{b≤0} with the crease rounded to radius r (a, b orthogonal distances)."""
    qa, qb = a + r, b + r
    return np.hypot(np.maximum(qa, 0), np.maximum(qb, 0)) + np.minimum(np.maximum(qa, qb), 0) - r


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def sd_box(px, py, pz, c, half, r=0.0):
    qx = np.abs(px - c[0]) - (half[0] - r)
    qy = np.abs(py - c[1]) - (half[1] - r)
    qz = np.abs(pz - c[2]) - (half[2] - r)
    out = np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2 + np.maximum(qz, 0) ** 2)
    return out + np.minimum(np.maximum(np.maximum(qx, qy), qz), 0) - r


def plate(d2, n, n_lo, n_hi, r_lo, r_hi):
    """2D region (d2 ≤ 0) × thickness [n_lo, n_hi]; edges rounded r_hi on the n_hi face, r_lo on n_lo."""
    return np.maximum(rq(d2, n - n_hi, r_hi), rq(d2, n_lo - n, r_lo))


class Grid2D:
    """Rasterised signed distance of a shapely region (negative inside), bilinear lookup."""

    def __init__(self, geom, x0, x1, y0, y1, h=0.05):
        nx, ny = int(round((x1 - x0) / h)) + 1, int(round((y1 - y0) / h)) + 1
        xs, ys = x0 + np.arange(nx) * h, y0 + np.arange(ny) * h
        XX, YY = np.meshgrid(xs, ys, indexing="ij")
        shapely.prepare(geom)
        inside = shapely.contains_xy(geom, XX.ravel(), YY.ravel()).reshape(nx, ny)
        d_out = ndimage.distance_transform_edt(~inside) * h
        d_in = ndimage.distance_transform_edt(inside) * h
        self.g = np.where(inside, -(d_in - h / 2), d_out - h / 2).astype(np.float32)
        self.x0, self.y0, self.h = x0, y0, h

    def __call__(self, x, y):
        x, y = np.broadcast_arrays(x, y)
        c = [((x - self.x0) / self.h).ravel(), ((y - self.y0) / self.h).ravel()]
        return ndimage.map_coordinates(self.g, c, order=1, mode="nearest").reshape(x.shape)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ─────────────────────────────── the design ──────────────────────────────
class Soft:
    def __init__(self, spec):
        self.spec = spec
        g = self.g = B.Geo(spec)
        self.R, self.Rc = g.R, g.Rc
        R = self.R
        o = self.o = B.outlines(spec)               # Rondo lens shape, nose notch (front view x,z)
        lens = o["lens"]
        x_end = B.HALF_CHORD + P.SOFT_RIM_OUT
        xs_f = np.linspace(-x_end, x_end, 241)
        brow = Polygon([(x, B.z_top(x)) for x in xs_f] + [(x, B.z_top(x) - P.BROW_H) for x in xs_f[::-1]])
        ends = []
        for sgn in (1, -1):
            xe = np.linspace(B.HALF_CHORD - P.END_W, x_end, 30)
            ends.append(Polygon([(sgn * x, B.z_top(x)) for x in xe] +
                                [(sgn * x, B.z_top(x) - P.END_H) for x in xe[::-1]]).buffer(0))
        closed = B.smooth(unary_union([brow] + ends))                      # slot zone (lens held top + ends)
        base = unary_union([closed, lens.buffer(P.SOFT_RIM_OUT, quad_segs=16)])
        small = base.buffer(2.0, quad_segs=16).buffer(-2.0, quad_segs=16)
        big = base.buffer(P.SOFT_TEMPLE_CLOSE, quad_segs=24).buffer(-P.SOFT_TEMPLE_CLOSE, quad_segs=24)
        upper = big.intersection(sbox(-200, P.SOFT_TEMPLE_CLOSE_ZMIN, 200, 200))
        f_out = unary_union([small, upper])
        ro = P.SOFT_OUTLINE_OPEN
        f_out = f_out.buffer(-ro, quad_segs=16).buffer(ro, quad_segs=16)
        f_out = Polygon(f_out.exterior)
        aperture = lens.buffer(-P.RIM_IN, quad_segs=16)
        l_open = lens.buffer(P.SLOT_CLEARANCE_INPLANE, quad_segs=16)
        rab = l_open.difference(closed)
        self.front = dict(f_out=f_out, aperture=aperture, closed=closed, l_open=l_open, rab=rab, lens=lens)

        def to_u(gm):
            gm = shapely.segmentize(gm, 0.25)
            return shapely.transform(gm, lambda c: np.column_stack([R * np.arcsin(np.clip(c[:, 0] / R, -1, 1)), c[:, 1]]))

        self.u = {k: to_u(v) for k, v in self.front.items()}
        ub = (-96.0, 96.0, -14.0, 68.0)
        t0 = time.time()
        self.gOut = Grid2D(self.u["f_out"], *ub)
        self.gAp = Grid2D(self.u["aperture"], *ub)
        self.gRab = Grid2D(self.u["rab"], *ub)
        self.gLop = Grid2D(self.u["l_open"], *ub)
        self.gLens = Grid2D(self.u["lens"], *ub)
        # radii (ρ about the cylinder axis)
        t = P.LENS_SHEET_T
        self.rS0, self.rS1 = R - t / 2 - P.SLOT_CLEARANCE_RADIAL, R + t / 2 + P.SLOT_CLEARANCE_RADIAL
        self.rF = self.rS1 + spec.brow_t
        self.rB = self.rS0 - P.LIP_T
        # arm frame
        self.z_arm = B.z_top(P.HINGE_X) - P.ARM_Z_BELOW_TOP
        ph = math.radians(P.SOFT_ARM_SPLAY_DEG)
        self.sp, self.cp = math.sin(ph), math.cos(ph)
        self.s_end = P.SOFT_ARM_L
        self.s_slot = self.s_end - P.SOFT_LOOP_WALL - P.STRAP_SLOT_W / 2
        self.s_j = P.SOFT_JOINT_S
        a2, slot2 = self.arm_outline()
        knob = unary_union([sbox(self.s_j - 1.0, -P.SOFT_NECK_W / 2, self.s_j + P.SOFT_KNOB_C, P.SOFT_NECK_W / 2),
                            Point(self.s_j + P.SOFT_KNOB_C, 0).buffer(P.SOFT_KNOB_R, quad_segs=24)])
        arm_side = unary_union([sbox(-60, -40, self.s_j, 40), knob])
        c = P.SOFT_JOINT_CLEAR
        tip_side = sbox(self.s_j + c, -40, 160, 40).difference(knob.buffer(c, quad_segs=24))
        self.side = dict(arm=a2, slot=slot2, knob=knob, arm_side=arm_side, tip_side=tip_side)
        sb = (-24.0, 104.0, -28.0, 28.0)
        self.gArm = Grid2D(a2, *sb)
        self.gArmSide = Grid2D(arm_side, *sb)
        self.gTip = Grid2D(tip_side, *sb)
        # Rx boss / pocket (same datum formulas as Rev-0.1 build_frame so build_rx fits unchanged)
        y_br = self.Rc - self.rB
        zt0 = B.z_top(0)
        bd = P.BOSS_D + 1.0
        self.boss = ((0.0, y_br - 0.5 + (bd + 0.5) / 2, zt0 - P.BROW_H / 2 - 0.5), (P.BOSS_W / 2, (bd + 0.5) / 2, (P.BROW_H - 1) / 2))
        py0 = y_br + P.BOSS_WALL
        cc = P.FDM_CLEARANCE
        self.pocket = ((0.0, py0 + (P.RX_POST_T + cc) / 2, zt0 - P.BROW_H - 0.5 + (P.BOSS_POCKET_DEPTH + 0.5) / 2),
                       ((P.RX_POST_W + cc) / 2, (P.RX_POST_T + cc) / 2, (P.BOSS_POCKET_DEPTH + 0.5) / 2))
        self.fm = dict(post_y=py0 + (P.RX_POST_T + cc) / 2, post_top=zt0 - P.BROW_H + P.BOSS_POCKET_DEPTH - cc,
                       z_arm=self.z_arm)
        self.t_grids = time.time() - t0

    def setup_nose(self, rm):
        """Rev-0.1 nose-pad outline / position / peg pocket, rebuilt as a rounded plate (R 1.5 all edges)."""
        n = self.o["notch"]
        band = n.buffer(-P.NOSE_PAD_INSET, quad_segs=8).difference(
            n.buffer(-P.NOSE_PAD_INSET - P.NOSE_PAD_BAND, quad_segs=8))
        band = band.intersection(sbox(-99, 2.0, 99, 99))
        top = sbox(-4.0, P.NOSE_H - 6.0, 4.0, rm["bridge_z0"] - P.FDM_CLEARANCE)
        shape = B.smooth(unary_union([band, top]), r_open=0.6, r_close=1.5)
        y_lip = self.g.y_at(self.g.r_lip_in, 0) + P.FDM_CLEARANCE + 0.3
        self.nose_y0 = max(y_lip, rm["np_y"] - P.NOSE_PAD_DEPTH / 2)
        self.gNose = Grid2D(shape, -30, 30, -6, 40)
        px, py, pz = P.NOSE_PAD_PEG
        c = P.FDM_CLEARANCE
        ztop = rm["bridge_z0"] - c
        hz = (ztop - rm["peg_bot"] + c + 1.0) / 2
        self.nose_pocket = ((0.0, rm["np_y"], ztop - (ztop - rm["peg_bot"] + c) / 2 + 0.5), ((px + c) / 2, (py + c) / 2, hz))
        self.nose_shape = shape

    # side view (s along the arm, zz = z − z_arm)
    def arm_outline(self):
        H0, H1, L = P.SOFT_ARM_H0, P.SOFT_ARM_H1, P.SOFT_ARM_TAPER_L
        ss = np.linspace(-3.0, self.s_end - P.SOFT_PAD_L + 4, 160)
        H = H1 + (H0 - H1) * (1 - smoothstep(0, L, ss))
        band = Polygon(list(zip(ss, H / 2)) + list(zip(ss[::-1], -H[::-1] / 2)))
        hl = P.STRAP_SLOT_H / 2 - P.STRAP_SLOT_W / 2
        slot = LineString([(self.s_slot, -hl), (self.s_slot, hl)]).buffer(P.STRAP_SLOT_W / 2, quad_segs=16)
        # teardrop paddle: hull of (slot + loop wall) and the joint-knob boss → no tab corners
        loop = slot.buffer(P.SOFT_LOOP_WALL, quad_segs=24)
        nose = Point(self.s_j + P.SOFT_KNOB_C, 0).buffer(P.SOFT_KNOB_R + P.SOFT_JOINT_CLEAR + 2.85, quad_segs=24)
        pad = unary_union([loop, nose]).convex_hull
        a = unary_union([band, pad])
        k = P.SOFT_PAD_CLOSE
        a = a.buffer(k, quad_segs=24).buffer(-k, quad_segs=24)
        a = a.buffer(-2.0, quad_segs=16).buffer(2.0, quad_segs=16)
        return a.difference(slot), slot

    def T(self, s):
        return P.SOFT_ARM_T1 + (P.SOFT_ARM_T0 - P.SOFT_ARM_T1) * (1 - smoothstep(0, P.SOFT_ARM_TAPER_L, s))

    def coords(self, XX, YY, mirror):
        AX = np.abs(XX) if mirror else XX
        rho = np.hypot(XX, YY - self.Rc)
        u = self.R * np.arctan2(XX, self.Rc - YY)
        dx, dy = AX - P.SOFT_ARM_X_IN, YY - P.SOFT_ARM_Y0
        s = dx * self.sp + dy * self.cp
        n = dx * self.cp - dy * self.sp
        return rho, u, s, n

    # ── fields ──
    def eval_cols(self, part, x, y, rho, u, s, n, Z):
        x, y, rho, u, s, n = (a[:, None] for a in (x, y, rho, u, s, n))
        z = Z[None, :]
        if part == "lens":
            t = P.LENS_SHEET_T / 2
            return np.maximum(self.gLens(u, z), np.abs(rho - self.R) - t)
        if part == "nose":
            d = plate(self.gNose(x, z), y, self.nose_y0, self.nose_y0 + P.NOSE_PAD_DEPTH, 1.5, 1.5)
            pc, ph = self.nose_pocket
            return np.maximum(d, -sd_box(x, y, z, pc, ph))
        zz = z - self.z_arm
        dArm = self.gArm(s, zz)
        arm = plate(dArm, n, 0.0, self.T(s), P.SOFT_ARM_R_IN, P.SOFT_ARM_R_OUT)
        if part == "tip":
            return np.maximum(arm, self.gTip(s, zz))
        arm = np.maximum(arm, self.gArmSide(s, zz))
        dO, dA = self.gOut(u, z), self.gAp(u, z)
        env = np.maximum(plate(dO, rho, self.rB, self.rF, P.SOFT_R_REAR_OUT, P.SOFT_R_FRONT_OUT),
                         plate(-dA, rho, self.rB, self.rF, P.SOFT_R_REAR_AP, P.SOFT_R_FRONT_AP))
        E = smin(env, arm, P.SOFT_BLEND_K)
        (bc, bh) = self.boss
        xb = np.abs(x)
        boss = sd_box(xb, y, z, bc, bh, P.SOFT_BOSS_R)
        E = smin(E, boss, P.SOFT_BOSS_BLEND_K)
        dR = np.maximum(self.gRab(u, z), np.abs(rho - self.R) - 10.0)
        E = np.minimum(rq(E, -dR, P.SOFT_R_RABBET), np.maximum(E, self.rS1 - rho))
        slot = np.maximum(self.gLop(u, z), np.abs(rho - (self.rS0 + self.rS1) / 2) - (self.rS1 - self.rS0) / 2)
        E = np.maximum(E, -slot)
        pc, phh = self.pocket
        E = np.maximum(E, -sd_box(x, y, z, pc, phh))
        return E

    def active(self, part, XX, YY, rho, u, s, n):
        if part == "lens":
            return (np.abs(rho - self.R) < 2.0) & (np.abs(u) < 90)
        if part == "nose":
            return np.ones_like(XX, dtype=bool)
        if part == "tip":
            return (n > -4) & (n < P.SOFT_ARM_T1 + 4) & (s > self.s_j - 4) & (s < self.s_end + 4)
        colF = (np.abs(rho - self.R) < 9.0) & (np.abs(u) < 95)
        colA = (n > -8) & (n < P.SOFT_ARM_T0 + 8) & (s > -16) & (s < self.s_j + P.SOFT_KNOB_C + P.SOFT_KNOB_R + 5)
        colB = (np.abs(XX) < 14) & (YY > -3) & (YY < 18)
        return colF | colA | colB

    def mesh(self, part, bounds, h=None, slab=48, chunk=6000):
        """Marching cubes of the part field in y-slabs; returns a merged trimesh (watertight by construction)."""
        from skimage.measure import marching_cubes
        h = h or P.SOFT_VOXEL
        (x0, x1), (y0, y1), (z0, z1) = bounds
        # irrational sub-voxel origin offset: keeps flat, axis-aligned faces (Rx-post pocket) off grid
        # planes, otherwise MC emits coincident vertices → non-manifold edges after merging
        x0, y0, z0 = x0 + 0.3137 * h, y0 + 0.2719 * h, z0 + 0.1414 * h
        X = x0 + np.arange(int(math.ceil((x1 - x0) / h)) + 1) * h
        Y = y0 + np.arange(int(math.ceil((y1 - y0) / h)) + 1) * h
        Z = z0 + np.arange(int(math.ceil((z1 - z0) / h)) + 1) * h
        mirror = part == "frame"
        V, F, nv = [], [], 0
        for j0 in range(0, len(Y) - 1, slab):
            j1 = min(j0 + slab, len(Y) - 1)
            Ys = Y[j0:j1 + 1]
            XX, YY = np.meshgrid(X, Ys, indexing="ij")
            rho, u, s, n = self.coords(XX, YY, mirror)
            act = self.active(part, XX, YY, rho, u, s, n)
            vol = np.full(XX.shape + (len(Z),), 25.0, np.float32)
            ii, jj = np.nonzero(act)
            for k in range(0, len(ii), chunk):
                i, j = ii[k:k + chunk], jj[k:k + chunk]
                vol[i, j, :] = self.eval_cols(part, XX[i, j], YY[i, j], rho[i, j], u[i, j], s[i, j], n[i, j], Z)
            vol[np.abs(vol) < 1e-3] = 1e-3
            if vol.min() >= 0:
                continue
            assert (vol[0] > 0).all() and (vol[-1] > 0).all() and (vol[:, :, 0] > 0).all() and (vol[:, :, -1] > 0).all(), \
                f"{part}: field touches the grid boundary"
            if j0 == 0:
                assert (vol[:, 0] > 0).all()
            if j1 == len(Y) - 1:
                assert (vol[:, -1] > 0).all()
            v, f, _, _ = marching_cubes(vol, 0.0, gradient_direction="ascent", allow_degenerate=True)
            v[:, 1] += j0
            V.append(v)
            F.append(f + nv)
            nv += len(v)
        v = np.concatenate(V) * h + np.array([x0, y0, z0])
        m = trimesh.Trimesh(v, np.concatenate(F), process=True)
        if m.volume < 0:
            m.invert()
        return m

    # bounds of each part (assembly coords, mm)
    def bounds(self, part):
        if part == "frame":
            y1 = P.SOFT_ARM_Y0 + (self.s_j + P.SOFT_KNOB_C + P.SOFT_KNOB_R + 3) * self.cp + 2
            return (-84.0, 84.0), (-5.0, y1), (-8.0, 61.0)
        if part == "tip":
            xa = P.SOFT_ARM_X_IN + (self.s_j - 3) * self.sp - 3
            xb = P.SOFT_ARM_X_IN + (self.s_end + 3) * self.sp + P.SOFT_ARM_T1 + 3
            ya = P.SOFT_ARM_Y0 + (self.s_j - 3) * self.cp - 3
            yb = P.SOFT_ARM_Y0 + (self.s_end + 3) * self.cp + 2
            return (xa, xb), (ya, yb), (self.z_arm - P.SOFT_PAD_HH - 4, self.z_arm + P.SOFT_PAD_HH + 4)
        if part == "lens":
            return (-80.0, 80.0), (-3.0, 34.0), (-4.0, 58.0)
        if part == "nose":
            return (-16.0, 16.0), (self.nose_y0 - 3, self.nose_y0 + P.NOSE_PAD_DEPTH + 3), (-3.0, 32.0)
        raise KeyError(part)


# ─────────────────────────────── helpers ─────────────────────────────────
def brep_mesh(shape, tol=0.02):
    return B.mesh_of(shape, tol=tol)


def mirror_x(m):
    mm = m.copy()
    mm.apply_transform(np.diag([-1.0, 1, 1, 1]))
    if mm.volume < 0:
        mm.invert()
    return mm


def to_manifold(m):
    import manifold3d as m3
    return m3.Manifold(m3.Mesh(vert_properties=np.asarray(m.vertices, np.float32),
                               tri_verts=np.asarray(m.faces, np.uint32)))


def decimate(m, faces):
    if len(m.faces) <= faces:
        return m
    try:
        d = m.simplify_quadric_decimation(face_count=faces)
    except TypeError:
        d = m.simplify_quadric_decimation(percent=1 - faces / len(m.faces))
    return d


def print_orient_mesh(name, m, phi):
    m = m.copy()
    if name == "frame":
        T = trimesh.transformations.rotation_matrix(math.pi, [0, 1, 0])          # brow down
    elif name == "tip_r":
        T = trimesh.transformations.rotation_matrix(math.pi / 2, [0, 1, 0]) @ \
            trimesh.transformations.rotation_matrix(phi, [0, 0, 1])               # outer face down
    elif name == "tip_l":
        T = trimesh.transformations.rotation_matrix(-math.pi / 2, [0, 1, 0]) @ \
            trimesh.transformations.rotation_matrix(-phi, [0, 0, 1])
    elif name in ("rx_insert", "nose_pad"):
        T = trimesh.transformations.rotation_matrix(math.pi / 2, [1, 0, 0])       # front face down
    else:
        T = np.eye(4)
    m.apply_transform(T)
    lo, hi = m.bounds
    m.apply_translation([-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]])
    return m


def frame_y_min_rondo():
    """Frontmost y of the Rev-0.1 Rondo frame (from its exported render mesh), or analytic fallback."""
    p = B.EXPORTS / "Rondo" / "_render_meshes" / "frame.stl"
    if p.exists():
        return float(trimesh.load(p).bounds[0][1]), "Rondo frame mesh"
    g6 = B.Geo(B.VARIANTS["Rondo"])
    return float(g6.Rc - g6.r_front), "analytic"


def eye_plane_y(base):
    R = P.radius(base)
    rb = R - P.LENS_SHEET_T / 2
    return R - math.sqrt(rb * rb - (P.PD_MM / 2) ** 2) + P.SOFT_VERTEX_MM


PRINT_NOTES = {
    "frame": "brow DOWN (one piece with both arms); 8 mm brim; organic supports touching buildplate under the arms "
             "(they float ~13 mm above the bed) and under the brow round",
    "tip_r": "outer face down, puzzle socket vertical; no supports",
    "tip_l": "mirror of tip_r",
    "rx_insert": "front face down; tree supports under ring outer ends + post",
    "nose_pad": "front face down; no supports",
}


# ─────────────────────────────── build + export + gates ──────────────────
def run(spec, out_dir: Path, gates=True):
    t0 = time.time()
    S = Soft(spec)
    print(f"   2D grids {S.t_grids:.1f}s", flush=True)
    meshes = {}
    meshes["frame"] = S.mesh("frame", S.bounds("frame"))
    print(f"   frame MC {time.time() - t0:.1f}s faces={len(meshes['frame'].faces)}", flush=True)
    tip = S.mesh("tip", S.bounds("tip"))
    meshes["tip_r"], meshes["tip_l"] = tip, mirror_x(tip)
    meshes["lens"] = S.mesh("lens", S.bounds("lens"), h=0.25)
    print(f"   tips+lens MC {time.time() - t0:.1f}s", flush=True)
    # Rx insert + nose pad: Rev-0.1 BRep parts, unchanged interfaces
    rx, rm = B.build_rx(S.g, S.fm)          # Rx insert: Rev-0.1 BRep, unchanged interface (behind the shield)
    breps = {"rx_insert": rx}
    meshes["rx_insert"] = brep_mesh(rx)
    S.setup_nose(rm)                          # nose pad: same outline/peg, rebuilt with R 1.5 rounded edges
    meshes["nose_pad"] = S.mesh("nose", S.bounds("nose"), h=0.15)
    flat_pts = [tuple(p) for p in S.u["lens"].exterior.coords]
    out_dir.mkdir(parents=True, exist_ok=True)
    phi = math.radians(P.SOFT_ARM_SPLAY_DEG)
    # STL (print orientation) — frame/tip from the full-resolution MC mesh
    for k, m in meshes.items():
        if k == "lens":
            continue
        print_orient_mesh(k, m, phi).export(out_dir / f"{k}.stl")
    B.write_dxf(flat_pts, out_dir / "lens_flat.dxf")
    rd = out_dir / "_render_meshes"
    rd.mkdir(exist_ok=True)
    light = {}
    for k, m in meshes.items():
        light[k] = decimate(m, 160_000 if k == "frame" else 40_000)
        light[k].export(rd / f"{k}.stl")
    print(f"   exported STL {time.time() - t0:.1f}s", flush=True)
    export_step(spec, light, breps, out_dir / "assembly.step")
    print(f"   STEP {time.time() - t0:.1f}s", flush=True)
    if not gates:
        return None
    res = gate(spec, S, meshes, light, phi, flat_pts)
    return res


def export_step(spec, light, breps, path):
    """Assembly STEP: true-BRep Rx insert / nose pad + sewn planar-faceted solids for the rounded parts.

    The rounded parts are mesh-derived (decimated, sewn, no PCURVEs) to keep the file small; use the STLs
    for smooth hero renders (Fusion: Insert → Mesh) and for printing.
    """
    from build123d import Compound, Solid, export_step as _exp
    from OCP.StlAPI import StlAPI_Reader
    from OCP.TopoDS import TopoDS_Shape, TopoDS
    from OCP.BRepBuilderAPI import BRepBuilderAPI_MakeSolid, BRepBuilderAPI_Sewing
    from OCP.TopAbs import TopAbs_SHELL
    from OCP.TopExp import TopExp_Explorer
    import tempfile
    kids = []
    budget = {"frame": 14_000, "lens": 2_500}
    for k, m in light.items():
        if k in breps:                      # Rx insert / nose pad go in as true BRep solids below
            continue
        mm = decimate(m, budget.get(k, 2_000))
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
        s = Solid(BRepBuilderAPI_MakeSolid((getattr(TopoDS, "Shell_s", None) or TopoDS.Shell)(ex.Current())).Solid()) if ex.More() else Solid(sh)
        s.label = k
        kids.append(s)
    for k, v in breps.items():
        v.label = k
        kids.append(v)
    asm = Compound(children=kids)
    asm.label = f"PitchIQ_{spec.name}"
    _exp(asm, path, write_pcurves=False)


def wall_samples(m):
    lm = decimate(m, 120_000)
    return B.wall_samples(lm)


def gate(spec, S, meshes, light, phi, flat_pts):
    import manifold3d  # noqa: F401
    res = {"variant": spec.name, "method": "rounded-profile SDF + marching cubes (soft.py)", "parts": {},
           "interference_mm3": {}, "wrap": {}}
    for name, m in meshes.items():
        po = print_orient_mesh(name, m, phi)
        bb = m.extents
        pbb = po.extents
        row = dict(
            is_valid=bool(m.is_volume),
            n_solids=int(len(m.split(only_watertight=False))) if name != "frame" else int(m.body_count),
            volume_mm3=round(float(m.volume), 1),
            mesh_watertight=bool(m.is_watertight),
            mesh_winding_consistent=bool(m.is_winding_consistent),
            n_faces=int(len(m.faces)),
            bbox_assembly=[round(float(v), 1) for v in bb],
            bbox_print=[round(float(v), 1) for v in pbb],
        )
        if name != "lens":
            fx, fy, fz = row["bbox_print"]
            row["fits_220"] = fx <= 220 and fy <= 220
            row["fits_180"] = fx <= 180 and fy <= 180
            row["z_le_60"] = fz <= P.FDM_MAX_Z
            row["wall_sample"] = wall_samples(m)
            row["print_note"] = PRINT_NOTES.get(name, "")
        res["parts"][name] = row
    # pairwise interference (exact mesh booleans, manifold3d)
    names = list(meshes)
    mf = {k: to_manifold(v) for k, v in meshes.items()}
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            la, ha = meshes[a].bounds
            lb, hb = meshes[b].bounds
            if (ha < lb).any() or (hb < la).any():
                continue
            inter = mf[a] ^ mf[b]
            vol = float(inter.volume()) if hasattr(inter, "volume") else float(inter.get_volume())
            res["interference_mm3"][f"{a}~{b}"] = round(vol, 4)
    w = P.wrap_at_pupil_deg(spec.base)
    res["wrap"] = dict(base=spec.base, R_mm=round(S.R, 1), wrap_at_pupils_deg=round(w, 1), target=P.FACE_FORM_TARGET_DEG,
                       in_target=P.FACE_FORM_TARGET_DEG[0] <= w <= P.FACE_FORM_TARGET_DEG[1],
                       lens_sheet_strain_pct=round(P.lens_strain(spec.base, P.LENS_SHEET_T) * 100, 2),
                       lens_flat_width_mm=round(max(p[0] for p in flat_pts) - min(p[0] for p in flat_pts), 1))
    # ── Rev-0.2 soft gates ──
    radii = dict(brow_top_and_outer_front=P.SOFT_R_FRONT_OUT, outer_rear=P.SOFT_R_REAR_OUT,
                 aperture_front=P.SOFT_R_FRONT_AP, aperture_rear=P.SOFT_R_REAR_AP, rabbet_and_lip_ends=P.SOFT_R_RABBET,
                 arm_outer_face=P.SOFT_ARM_R_OUT, arm_head_face=P.SOFT_ARM_R_IN, boss=P.SOFT_BOSS_R,
                 front_outline_in_plane=P.SOFT_OUTLINE_OPEN, nose_pad_edges=1.5,
                 paddle_rear_side_view=round(P.SOFT_LOOP_WALL + P.STRAP_SLOT_W / 2, 2))
    y_rondo, src = frame_y_min_rondo()
    y_soft = float(meshes["frame"].bounds[0][1])
    e6, e5 = eye_plane_y(6), eye_plane_y(spec.base)
    proj_r, proj_s = e6 - y_rondo, e5 - y_soft
    # strap-anchor protrusion: lateral extent of the tip beyond the arm's head-side face line (n = 0)
    tv = meshes["tip_r"].vertices
    n_tip = (tv[:, 0] - P.SOFT_ARM_X_IN) * S.cp - (tv[:, 1] - P.SOFT_ARM_Y0) * S.sp
    fv = meshes["frame"].vertices
    right = fv[:, 0] > 0
    s_f = (fv[right, 0] - P.SOFT_ARM_X_IN) * S.sp + (fv[right, 1] - P.SOFT_ARM_Y0) * S.cp
    n_f = (fv[right, 0] - P.SOFT_ARM_X_IN) * S.cp - (fv[right, 1] - P.SOFT_ARM_Y0) * S.sp
    arm_sel = s_f > 20
    rondo_tip = None
    rp = B.EXPORTS / "Rondo" / "gates.json"
    if rp.exists():
        rr = json.loads(rp.read_text())
        rondo_tip = rr["parts"].get("tip_r", {}).get("bbox_assembly", [None])[0]
    res["soft"] = dict(
        min_external_radius_mm=min(v for k, v in radii.items()),
        radii_by_construction_mm=radii,
        radius_note=("guaranteed by construction (exact rounded-corner distance fields; smooth unions only add "
                     "material in concave corners). Unrounded edges: internal lens-slot mouth (filled by the lens), "
                     "Rx-post pocket mouth, and the flush puzzle-joint seam between arm and colour tip. The Rx insert is the "
                     "unchanged Rev-0.1 BRep carrier (sits behind the shield, not an external surface)."),
        forward_projection_mm=dict(
            definition=f"eye plane = lens back surface at the pupils (PD {P.PD_MM}) + {P.SOFT_VERTEX_MM} mm vertex; "
                       "projection = eye plane − frontmost frame point (y)",
            rondo=round(proj_r, 2), soft=round(proj_s, 2), change_pct=round((proj_s / proj_r - 1) * 100, 1),
            target_pct=-20.0, met=proj_s <= 0.8 * proj_r, rondo_source=src,
            brow_standoff_ahead_of_lens_front=round(S.rF - (S.R + P.LENS_SHEET_T / 2), 2)),
        strap_anchor=dict(
            protrusion_beyond_head_face_mm=round(float(n_tip.max() - min(0.0, n_tip.min())), 2),
            limit_mm=P.SOFT_STRAP_PROTRUSION_MAX,
            ok=float(n_tip.max() - min(0.0, n_tip.min())) <= P.SOFT_STRAP_PROTRUSION_MAX,
            rondo_tip_x_thickness_mm=rondo_tip,
            slot_mm=[P.STRAP_SLOT_H, P.STRAP_SLOT_W], strap_range_mm=[20, 25]),
        arm_thickness_mm=dict(root=P.SOFT_ARM_T0, rear=P.SOFT_ARM_T1,
                              measured_max_lateral_extent_s_gt_20=round(float(n_f[arm_sel].max() - n_f[arm_sel].min()), 2)),
    )
    ok_parts = all(r["is_valid"] and r["n_solids"] == 1 and r["mesh_watertight"] and r["volume_mm3"] > 0
                   for r in res["parts"].values())
    ok_bed = all(r.get("fits_220", True) and r.get("z_le_60", True) for r in res["parts"].values())
    ok_int = all(v < 1e-3 for v in res["interference_mm3"].values())
    ok_strap = res["soft"]["strap_anchor"]["ok"]
    res["summary"] = dict(valid_manifold_positive=ok_parts, bed220_z60=ok_bed, interference_zero=ok_int,
                          arm_frame_interference={}, strap_protrusion_ok=ok_strap,
                          forward_projection_target_met=res["soft"]["forward_projection_mm"]["met"])
    return res
