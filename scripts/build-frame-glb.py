#!/usr/bin/env python3
"""Build public/models/fieldvzn-rev05.glb from the rev-0.5 assembled STLs for the web 3D frame viewer.

Usage:
  python scripts/build-frame-glb.py [ASSEMBLY_DIR] [OUT_GLB]

Requires: pip install trimesh fast-simplification   (fast-simplification is optional; without it
the meshes are not decimated and the GLB may exceed the 3 MB budget).

Source CAD space is Z-up with the lens front toward +Y and temples/strap toward -Y, in millimetres.
Output is Y-up, front toward +Z (the three.js default camera side), 1 unit = 100 mm, centred on the
front part's bounding box. The five parts stay separate named nodes so the viewer can colour and
explode them: front, arm_left, arm_right, band_left, band_right.
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import trimesh

DEFAULT_ASSEMBLY = (
    Path(__file__).resolve().parent.parent
    / "hardware" / "glasses" / "exports" / "rev-0.5" / "FieldVZN" / "_assembly"
)
DEFAULT_OUT = Path(__file__).resolve().parent.parent / "public" / "models" / "fieldvzn-rev05.glb"

# node name -> (STL file, share of the face budget)
PARTS = {
    "front": ("P1_front.stl", 0.55),
    "arm_left": ("A_arm_left.stl", 0.08),
    "arm_right": ("A_arm_right.stl", 0.08),
    "band_left": ("P2_band_left.stl", 0.08),
    "band_right": ("P3_band_right.stl", 0.21),
}
TOTAL_FACES = 50_000
MAX_BYTES = 3 * 1024 * 1024
SCALE = 0.01  # mm -> 100 mm units

# CAD (x, y, z) -> three (-x, z, y): proper rotation, Y-up, front toward +Z.
CAD_TO_Y_UP = np.array(
    [[-1, 0, 0, 0], [0, 0, 1, 0], [0, 1, 0, 0], [0, 0, 0, 1]], dtype=float
)


def decimate(mesh: trimesh.Trimesh, target: int) -> trimesh.Trimesh:
    if len(mesh.faces) <= target:
        return mesh
    try:
        return mesh.simplify_quadric_decimation(face_count=target)
    except Exception as exc:  # decimator missing or failed: keep full detail
        print(f"  decimation skipped ({exc})", file=sys.stderr)
        return mesh


def main() -> int:
    src = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_ASSEMBLY
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else DEFAULT_OUT

    meshes: dict[str, trimesh.Trimesh] = {}
    for name, (fname, share) in PARTS.items():
        mesh = trimesh.load(src / fname, force="mesh")
        before = len(mesh.faces)
        mesh = decimate(mesh, int(TOTAL_FACES * share))
        mesh.apply_transform(CAD_TO_Y_UP)
        mesh.apply_scale(SCALE)
        mesh.merge_vertices()
        mesh.fix_normals()
        meshes[name] = mesh
        print(f"{name}: {before} -> {len(mesh.faces)} faces")

    centre = meshes["front"].bounds.mean(axis=0)
    scene = trimesh.Scene()
    for name, mesh in meshes.items():
        mesh.apply_translation(-centre)
        mesh.visual = trimesh.visual.TextureVisuals(
            material=trimesh.visual.material.PBRMaterial(
                name=name,
                baseColorFactor=[40, 44, 48, 255],
                metallicFactor=0.1,
                roughnessFactor=0.6,
            )
        )
        scene.add_geometry(mesh, node_name=name, geom_name=name)

    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(scene.export(file_type="glb"))
    size = out.stat().st_size
    total = sum(len(m.faces) for m in meshes.values())
    print(f"wrote {out} ({size / 1024 / 1024:.2f} MB, {total} faces)")
    if size > MAX_BYTES:
        print("WARNING: GLB exceeds 3 MB", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
