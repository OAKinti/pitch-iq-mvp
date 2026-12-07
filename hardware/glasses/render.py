"""Offscreen shaded renders (matplotlib Poly3DCollection, painter-sorted, orthographic).

Simple and robust on Windows; owner does final hero renders in Fusion 360 from assembly.step.
Usage: run.sh hardware/glasses/render.py [--variant Strike ...] [--sheet]
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import trimesh  # noqa: E402
from matplotlib.colors import to_rgb  # noqa: E402
from mpl_toolkits.mplot3d.art3d import Poly3DCollection  # noqa: E402

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import params as P  # noqa: E402

EXPORTS = HERE / "exports" / "range"
RENDERS = HERE / "renders" / "range"
CAPTION = "unvalidated display prototype — not eye protection"

VIEWS = {  # name: (elev, azim)   front of the frame faces -Y
    "iso": (14, -58),
    "front": (0, -90),
    "side": (0, 0),
    "top": (89.9, -90),
}
ACCENT_PARTS = {"tip_r", "tip_l", "sensor_pod", "nose_pad"}


def part_color(name, colorway):
    frame_c, accent_c = P.COLORWAYS[colorway]
    if name == "lens":
        return to_rgb("#3A5866"), 0.42
    if name in ACCENT_PARTS:
        return to_rgb(accent_c), 1.0
    if name == "rx_insert":
        return tuple(c * 0.8 for c in to_rgb(frame_c)), 1.0
    return to_rgb(frame_c), 1.0


def load(variant):
    d = EXPORTS / variant / "_render_meshes"
    return {p.stem: trimesh.load(p, process=False) for p in sorted(d.glob("*.stl"))}


def draw(ax, meshes, colorway, elev, azim):
    tris, cols = [], []
    e, a = np.radians(elev), np.radians(azim)
    cam = np.array([np.cos(e) * np.cos(a), np.cos(e) * np.sin(a), np.sin(e)])
    light = cam + np.array([-0.4, -0.2, 0.9])
    light /= np.linalg.norm(light)
    order = sorted(meshes, key=lambda k: k == "lens")  # lens last helps translucency
    for name in order:
        m = meshes[name]
        rgb, alpha = part_color(name, colorway)
        n = m.face_normals
        lam = np.abs(n @ light)
        spec = np.abs(n @ cam) ** 24 * (0.0 if name == "lens" else 0.18)
        shade = 0.32 + 0.50 * lam
        c = np.clip(np.outer(shade, rgb) + spec[:, None], 0, 1)
        rgba = np.hstack([c, np.full((len(c), 1), alpha)])
        tris.append(m.triangles)
        cols.append(rgba)
    T = np.concatenate(tris)
    C = np.concatenate(cols)
    pc = Poly3DCollection(T, facecolors=C, edgecolors=C, linewidths=0.15)
    ax.add_collection3d(pc)
    allv = T.reshape(-1, 3)
    lo, hi = allv.min(0), allv.max(0)
    ctr, span = (lo + hi) / 2, (hi - lo).max() / 2 * 0.98
    ax.set_xlim(ctr[0] - span, ctr[0] + span)
    ax.set_ylim(ctr[1] - span, ctr[1] + span)
    ax.set_zlim(ctr[2] - span, ctr[2] + span)
    ax.set_box_aspect((1, 1, 1))
    ax.set_proj_type("ortho")
    ax.view_init(elev=elev, azim=azim)
    ax.set_axis_off()


def render_view(variant, spec, meshes, view, path, transparent=False, px=1200, label=True):
    elev, azim = VIEWS[view]
    fig = plt.figure(figsize=(px / 100, px / 100 * 0.75), dpi=100)
    bg = (0, 0, 0, 0) if transparent else P.RENDER_BG
    fig.patch.set_facecolor(bg)
    ax = fig.add_axes([-0.12, -0.2, 1.24, 1.4], projection="3d")
    ax.set_facecolor(bg)
    draw(ax, meshes, spec["colorway"], elev, azim)
    if label:
        fig.text(0.03, 0.94, variant.upper(), color=P.RENDER_ACCENT, fontsize=22, fontweight="bold", family="DejaVu Sans")
        fig.text(0.03, 0.895, axes_line(spec) + f"   ·   {view}", color="#9AA4AE", fontsize=11)
        fig.text(0.03, 0.03, CAPTION, color="#6B7480", fontsize=9)
    fig.savefig(path, facecolor=bg, transparent=transparent)
    plt.close(fig)


def axes_line(s):
    pod = {"none": "no pod", "strap_integrated": "strap pod", "temple_integrated": "temple pod"}[s["pod"]]
    tip = " · colour tip" if s["color_tip"] else ""
    return (f"{s['rim'].replace('_', ' ')} · brow {s['brow_t']} · {s['base']}-base · {s['lower']} edge · "
            f"{s['arm'].replace('_', ' ')} · {pod}{tip} · {s['colorway'].replace('black_', 'black+').replace('_', ' ')}")


def render_variant(variant, views=("iso", "front", "side", "top"), hero=True):
    spec = json.loads((EXPORTS / variant / "gates.json").read_text())["spec"]
    meshes = load(variant)
    RENDERS.mkdir(parents=True, exist_ok=True)
    out = []
    for v in views:
        p = RENDERS / f"{variant}_{v}.png"
        render_view(variant, spec, meshes, v, p)
        out.append(p)
    if hero:
        p = RENDERS / f"{variant}_hero.png"
        render_view(variant, spec, meshes, "iso", p, transparent=True, label=False)
        out.append(p)
    return out


def contact_sheet(variants):
    import matplotlib.image as mpimg
    n = len(variants)
    cols = 4
    rows = (n + cols - 1) // cols
    fig = plt.figure(figsize=(cols * 6, rows * 4.5 + 1.2), dpi=100)
    fig.patch.set_facecolor(P.RENDER_BG)
    fig.text(0.015, 1 - 0.35 / (rows * 4.5 + 1.2), "PITCHIQ FRAMES — DESIGN RANGE REV-0.1", color=P.RENDER_ACCENT,
             fontsize=26, fontweight="bold")
    fig.text(0.015, 1 - 0.85 / (rows * 4.5 + 1.2), f"{n} parametric variants · 3/4 view · {CAPTION}",
             color="#9AA4AE", fontsize=13)
    top = 1 - 1.2 / (rows * 4.5 + 1.2)
    for i, v in enumerate(variants):
        r, c = divmod(i, cols)
        h = top / rows
        ax = fig.add_axes([c / cols, top - (r + 1) * h, 1 / cols, h])
        img = mpimg.imread(RENDERS / f"{v}_iso.png")
        ax.imshow(img)
        ax.set_axis_off()
    p = RENDERS / "contact_sheet.png"
    fig.savefig(p, facecolor=P.RENDER_BG)
    plt.close(fig)
    return p


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--variant", action="append")
    ap.add_argument("--sheet", action="store_true")
    ap.add_argument("--only-iso", action="store_true")
    a = ap.parse_args()
    for v in a.variant or []:
        views = ("iso",) if a.only_iso else ("iso", "front", "side", "top")
        for p in render_variant(v, views=views):
            print("wrote", p, flush=True)
    if a.sheet:
        done = [p.name for p in EXPORTS.iterdir() if (RENDERS / f"{p.name}_iso.png").exists()]
        import build  # noqa: E402  (ordering from VARIANTS)
        order = [k for k in build.VARIANTS if k in done]
        print("wrote", contact_sheet(order))
