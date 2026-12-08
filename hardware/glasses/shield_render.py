"""Renders for Rev-0.3 PitchShield (matplotlib, offscreen). Called from shield.py, or standalone:
    run.sh hardware/glasses/shield_render.py [exports dir]
Writes renders/rev-0.3/PitchShield_{hero,front,side,top,back,iso,on_head,print_plates}.png (git-ignored).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import trimesh  # noqa: E402
from matplotlib.colors import to_rgb  # noqa: E402
from matplotlib.patches import Rectangle  # noqa: E402
from mpl_toolkits.mplot3d.art3d import Poly3DCollection  # noqa: E402

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
CAPTION = "PitchShield Rev-0.3 - unvalidated display prototype - not eye protection"
REN = HERE / "renders" / "rev-0.3"
FN = {"P1": "P1_front.stl", "P2": "P2_back_left.stl", "P3": "P3_back_right.stl"}
COL = {"P1": "#2a2d32", "P2": "#2a2d32", "P3": "#2a2d32", "head": "#C9A88A"}   # charcoal albedo
LIGHT = np.array([0.85, 0.45, 0.28])            # raking key light, low and from the front-right
LIGHT = LIGHT / np.linalg.norm(LIGHT)
FILL = np.array([-0.8, 0.2, 0.35]) / np.linalg.norm([-0.8, 0.2, 0.35])   # cool fill from the left


def light_mesh(m, faces=60_000):
    if len(m.faces) <= faces:
        return m
    try:
        return m.simplify_quadric_decimation(face_count=faces)
    except TypeError:
        return m.simplify_quadric_decimation(percent=1 - faces / len(m.faces))


def add_mesh(ax, m, color, alpha=1.0, view=None):
    tri = m.vertices[m.faces]
    nrm = m.face_normals
    key = np.clip(nrm @ LIGHT, 0, 1)
    fill = np.clip(nrm @ FILL, 0, 1)
    base = np.array(to_rgb(color))
    shade = 0.45 + 1.25 * key ** 1.4 + 0.55 * fill
    spec = 0.35 * key ** 24                                       # soft satin highlight along the raking light
    fc = np.clip(base[None, :] * shade[:, None] + spec[:, None], 0, 1)
    pc = Poly3DCollection(tri, facecolors=np.column_stack([fc, np.full(len(fc), alpha)]), linewidths=0)
    ax.add_collection3d(pc)


def setup(ax, lo, hi, elev, azim):
    c = (lo + hi) / 2
    r = (hi - lo).max() / 2 * 1.02
    ax.set_xlim(c[0] - r, c[0] + r)
    ax.set_ylim(c[1] - r, c[1] + r)
    ax.set_zlim(c[2] - r, c[2] + r)
    ax.set_box_aspect((1, 1, 1))
    ax.view_init(elev=elev, azim=azim)
    try:
        ax.set_proj_type("ortho")
    except Exception:
        pass
    ax.set_axis_off()


def head_mesh(C=None):
    """Headform ellipsoid: brow-plane (Z=+18) section = design ellipse 156 x 200 scaled to circumference C,
    glabella fixed at Y=+12 (as the fit check in shield.py)."""
    import shield as S
    a, b, yc = S.head(C) if C else (78.0, 100.0, -88.0)
    m = trimesh.creation.icosphere(subdivisions=4)
    m.apply_scale([a, b, 112 * a / 78])
    m.apply_translation([0, yc, 18])
    return m


def ears():
    out = []
    for sx in (1, -1):
        e = trimesh.creation.icosphere(subdivisions=2)
        e.apply_scale([7, 14, 30])
        e.apply_translation([sx * 80, -95, -18])           # ear: top at Z ~ +12 (helix), below the arm (Z >= 14)
        out.append(e)
    return out


def load(exp):
    a = Path(exp) / "_assembly"
    return {k: light_mesh(trimesh.load(a / v)) for k, v in FN.items()}


def render_all(exp, res=None):
    REN.mkdir(parents=True, exist_ok=True)
    M = load(exp)
    allv = np.concatenate([m.vertices for m in M.values()])
    lo, hi = allv.min(0), allv.max(0)
    views = {"hero": (12, 58), "front": (0, 90), "side": (0, 0), "left": (0, 180), "top": (89.9, 90),
             "back": (8, -90), "iso": (28, 35)}
    for name, (el, az) in views.items():
        fig = plt.figure(figsize=(9, 7), dpi=110)
        ax = fig.add_subplot(111, projection="3d")
        for k, m in M.items():
            add_mesh(ax, m, COL[k])
        setup(ax, lo, hi, el, az)
        fig.text(0.5, 0.03, CAPTION, ha="center", fontsize=9, color="#555")
        fig.text(0.5, 0.95, f"PitchShield - {name}", ha="center", fontsize=13)
        fig.savefig(REN / f"PitchShield_{name}.png", bbox_inches="tight")
        plt.close(fig)
    # on head: front, side, top
    C_fit = 562.3                                   # design headform; parts are printed at the nominal click 7 (~570)
    H = light_mesh(head_mesh(C_fit), 6000)
    E = ears()
    fig = plt.figure(figsize=(16, 6), dpi=100)
    for i, (t, (el, az)) in enumerate((("front", (0, 90)), ("side (right)", (0, 0)), ("top", (89.9, 90)))):
        ax = fig.add_subplot(1, 3, i + 1, projection="3d")
        add_mesh(ax, H, COL["head"], 1.0)
        for e in E:
            add_mesh(ax, e, "#B98F70", 1.0)
        for k, m in M.items():
            add_mesh(ax, m, COL[k])
        setup(ax, np.array([-110, -200, -60]), np.array([110, 40, 80]), el, az)
        ax.set_title(t)
    fit = (res or {}).get("fit", {})
    if fit:
        fig.text(0.5, 0.06, f"design headform {C_fit:.0f} mm brow circumference; parts at the as-printed nominal buckle "
                 f"position (click {fit['adjust'].get('printed_position', '?')}, ~570 mm); band clearance "
                 f"{fit.get('band_clear_562_nominal_mm', '?')} mm", ha="center", fontsize=9)
        fig.text(0.5, 0.02, f"cornea {fit['cornea_to_shield_mm']} mm | glabella {fit['glabella_to_shield_mm']} mm | "
                 f"temples {fit['temple_clear_P1_nominal_mm']} mm | ear-top +{fit['ear_top_clearance_mm']} mm | "
                 f"heads {fit['adjust']['head_circumference_min_setting_mm']:.0f}-"
                 f"{fit['adjust']['head_circumference_max_setting_mm']:.0f} mm  ({CAPTION})", ha="center", fontsize=9)
    fig.savefig(REN / "PitchShield_on_head.png", bbox_inches="tight")
    plt.close(fig)
    # print plates (from the oriented STLs)
    fig = plt.figure(figsize=(18, 6.5), dpi=100)
    for i, k in enumerate(FN):
        p = Path(exp) / FN[k]
        if not p.exists():
            p = Path(exp) / ("FAILED_" + FN[k])
        m = light_mesh(trimesh.load(p), 50_000)
        ax = fig.add_subplot(1, 3, i + 1, projection="3d")
        add_mesh(ax, m, COL[k])
        bx, by = 125, 105
        xs, ys = [-bx, bx, bx, -bx, -bx], [-by, -by, by, by, -by]
        ax.plot(xs, ys, [0] * 5, color="#1E88E5", lw=1.2)
        e = m.extents
        ax.plot([-e[0] / 2 - 6, e[0] / 2 + 6, e[0] / 2 + 6, -e[0] / 2 - 6, -e[0] / 2 - 6],
                [-e[1] / 2 - 6, -e[1] / 2 - 6, e[1] / 2 + 6, e[1] / 2 + 6, -e[1] / 2 - 6], [0] * 5, color="#E53935", lw=0.8)
        setup(ax, np.array([-bx, -by, 0]), np.array([bx, by, 60]), 32, -60)
        ax.set_title(f"{k}: {e[0]:.0f} x {e[1]:.0f} x {e[2]:.0f} mm (blue 250x210 bed, red = 6 mm brim)", fontsize=9)
    fig.text(0.5, 0.02, "upside-down on the coplanar Z=+26 top edge; no supports  |  " + CAPTION, ha="center", fontsize=9)
    fig.savefig(REN / "PitchShield_print_plates.png", bbox_inches="tight")
    plt.close(fig)
    return REN


if __name__ == "__main__":
    exp = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / "exports" / "rev-0.3" / "PitchShield"
    gp = exp / "gates.json"
    render_all(exp, json.loads(gp.read_text()) if gp.exists() else None)
