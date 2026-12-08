"""Renders for the FieldVZN Shield (assembly views, on-head, print plates). Unvalidated display prototype."""
from __future__ import annotations

import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import trimesh  # noqa: E402

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import shield_render as SR  # noqa: E402
import fieldvzn as FV  # noqa: E402

EXP = FV.OUT
REN = FV.REN
FN = {"P1": "P1_front.stl", "AR": "A_arm_right.stl", "AL": "A_arm_left.stl", "P2": "P2_band_left.stl",
      "P3": "P3_band_right.stl"}
COL = {"P1": "#2a2d32", "AR": "#34383e", "AL": "#34383e", "P2": "#3a3f45", "P3": "#3a3f45"}
CAP = f"FieldVZN Shield rev-{FV.REV} - unvalidated display prototype - not eye protection"


def load(which=("P1", "AR", "AL", "P2", "P3")):
    return {k: SR.light_mesh(trimesh.load(EXP / "_assembly" / FN[k]), 70_000) for k in which}


def view(ms, name, elev, azim, title, head=False, size=(8, 6)):
    fig = plt.figure(figsize=size, dpi=110)
    ax = fig.add_subplot(111, projection="3d")
    allv = np.concatenate([m.vertices for m in ms.values()])
    lo, hi = allv.min(0), allv.max(0)
    if head:
        h = SR.head_mesh()
        SR.add_mesh(ax, SR.light_mesh(h, 8000), SR.COL["head"], 0.35)
        lo, hi = np.minimum(lo, h.bounds[0]), np.maximum(hi, h.bounds[1])
    for k, m in ms.items():
        SR.add_mesh(ax, m, COL[k])
    SR.setup(ax, lo, hi, elev, azim)
    ax.set_title(title, fontsize=12)
    fig.text(0.5, 0.02, CAP, ha="center", fontsize=8, color="#555")
    fig.savefig(REN / f"FieldVZN_{name}.png", bbox_inches="tight")
    plt.close(fig)


def main():
    REN.mkdir(parents=True, exist_ok=True)
    ms = load()
    view(ms, "hero", 18, 55, f"FieldVZN Shield rev-{FV.REV} - front 3/4")
    view({"P1": ms["P1"]}, "front", 4, 90, "Front (P1) - open lenses, nose pads, camera")
    view(ms, "side", 2, 0, "Right side - hinge, eye+VZN logo, FIELDVZN")
    view(ms, "left", 2, 180, "Left side - eye+VZN logo")
    view(ms, "top", 89, 90, "Top")
    view(ms, "inside", 10, -90, "Inside (from behind)")
    view(ms, "on_head", 15, 40, "On the 562 mm design headform", head=True)
    # hinge close-up (right)
    p1, ar = ms["P1"], ms["AR"]
    p_h, _, _ = FV.local_frame(FV.D4(1.0).R)
    c = np.array([p_h[0], p_h[1], 20.0])
    box = trimesh.creation.box(extents=[30, 30, 30])
    box.apply_translation(c)
    sub = {}
    for k, m in (("P1", p1), ("AR", ar)):
        sl = m.slice_plane(c - [0, 0, 0], [0, 0, 1], cap=False)
        sel = np.all(np.abs(m.triangles_center - c) < 15, axis=1)
        mm = m.submesh([np.nonzero(sel)[0]], append=True)
        sub[k] = mm
    view(sub, "hinge_closeup", 35, 20, "Right hinge (pin = 1.75 mm filament)")
    # print plates
    fig = plt.figure(figsize=(15, 5), dpi=110)
    plates = [("Printer 1: P1 front (upside-down)", ["P1_front.stl"]),
              ("Printer 2: both arms (right-side-up)", ["A_arm_right.stl", "A_arm_left.stl"]),
              ("Printer 3: back band P2 + P3 (upside-down)", ["P2_band_left.stl", "P3_band_right.stl"])]
    for i, (t, files) in enumerate(plates):
        ax = fig.add_subplot(1, 3, i + 1, projection="3d")
        off = 0.0
        allv = []
        for f in files:
            m = SR.light_mesh(trimesh.load(EXP / f), 50_000)
            m.apply_translation([0, off, 0])
            off += m.extents[1] + 8
            SR.add_mesh(ax, m, "#34383e")
            allv.append(m.vertices)
        v = np.concatenate(allv)
        bed = np.array([[-125, -105, 0], [125, 105, 0]])
        SR.setup(ax, np.minimum(v.min(0), bed[0]), np.maximum(v.max(0), bed[1]), 30, -60)
        xs = [-125, 125, 125, -125, -125]
        ys = [-105, -105, 105, 105, -105]
        ax.plot(xs, ys, [0] * 5, color="#999")
        ax.set_title(t, fontsize=10)
    fig.text(0.5, 0.02, CAP, ha="center", fontsize=8, color="#555")
    fig.savefig(REN / "FieldVZN_print_plates.png", bbox_inches="tight")
    plt.close(fig)
    print("renders ->", REN)


if __name__ == "__main__":
    main()
