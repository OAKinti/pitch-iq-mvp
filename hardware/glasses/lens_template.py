"""1:1 printable lens cutting template (PDF, A4 + Letter landscape) from a variant's lens_flat.dxf.

Print at 100 % / "actual size" (no fit-to-page), check the 50 mm scale bar with a ruler, then cut
0.5–1.0 mm clear PETG/acetate sheet with scissors along the outline.
Usage: run.sh hardware/glasses/lens_template.py Strike [Captain ...]
"""
from __future__ import annotations

import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import params as P  # noqa: E402

PAPERS = {"A4": (297.0, 210.0), "Letter": (279.4, 215.9)}   # landscape, mm
MM = 1 / 25.4


def read_dxf_polyline(path: Path):
    tok = path.read_text().split("\n")
    pts, i = [], 0
    while i < len(tok) - 1:
        if tok[i].strip() == "10":
            x = float(tok[i + 1]); y = float(tok[i + 3]); pts.append((x, y)); i += 4
        else:
            i += 1
    return pts


def make(variant: str, out_dir: Path):
    pts = read_dxf_polyline(HERE / "exports" / "range" / variant / "lens_flat.dxf")
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    w, h = max(xs) - min(xs), max(ys) - min(ys)
    out = []
    for paper, (pw, ph) in PAPERS.items():
        fig = plt.figure(figsize=(pw * MM, ph * MM))
        ax = fig.add_axes([0, 0, 1, 1])
        ax.set_xlim(0, pw); ax.set_ylim(0, ph); ax.set_aspect("equal"); ax.axis("off")
        ox = (pw - w) / 2 - min(xs)
        oy = (ph - h) / 2 - min(ys) + 8
        loop = pts + [pts[0]]
        ax.plot([p[0] + ox for p in loop], [p[1] + oy for p in loop], color="black", lw=0.6)
        # centre mark
        cx = ox + (min(xs) + max(xs)) / 2
        ax.plot([cx, cx], [oy + max(ys) + 2, oy + max(ys) + 6], color="black", lw=0.4)
        ax.text(cx, oy + max(ys) + 7, "centre / top", ha="center", fontsize=6)
        # 50 mm scale bar
        sx, sy = 15, 18
        ax.plot([sx, sx + 50], [sy, sy], color="black", lw=1.2)
        for t in (sx, sx + 50):
            ax.plot([t, t], [sy - 2, sy + 2], color="black", lw=1.0)
        ax.text(sx + 25, sy + 3, "50 mm — measure to check 100 % scale", ha="center", fontsize=7)
        ax.text(12, ph - 12, f"PitchIQ Frames — {variant} — lens cutting template 1:1 ({paper})", fontsize=10,
                fontweight="bold")
        ax.text(12, ph - 18, (f"Print at 100 % / actual size. Cut 0.5–1.0 mm clear PETG/acetate (design: "
                              f"{P.LENS_SHEET_T} mm) on the line. Flat width {w:.1f} mm × {h:.1f} mm "
                              f"(unrolled from the {variant} base curve, design sheet {P.LENS_SHEET_T} mm)."), fontsize=7)
        ax.text(12, ph - 23, "Bow the sheet, slide the top edge up into the brow groove, seat the sides/bottom. "
                "Unvalidated display prototype — not eye protection.", fontsize=7)
        p = out_dir / f"lens_template_{variant}_{paper}.pdf"
        fig.savefig(p)
        plt.close(fig)
        out.append(p)
    return out


if __name__ == "__main__":
    for v in sys.argv[1:]:
        d = HERE / "exports" / "range" / v
        for p in make(v, d):
            print("wrote", p)
