#!/usr/bin/env bash
# Pinned toolchain wrapper: ./hardware/glasses/run.sh hardware/glasses/build.py --all
export PYTHONIOENCODING=utf-8
exec uv run --python 3.12 --with build123d==0.14.0 --with trimesh --with matplotlib --with numpy --with shapely --with rtree --with scipy --with scikit-image --with manifold3d --with fast-simplification python "$@"
