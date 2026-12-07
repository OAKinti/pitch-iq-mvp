"""Extract offline MediaPipe 33-point pose JSON and AR film MP4 from video."""

from __future__ import annotations

import argparse
import json
import math
import shutil
import subprocess
import sys
import urllib.request
from pathlib import Path
from typing import Any, Iterable, Sequence

MODEL_URL_TEMPLATE = (
    "https://storage.googleapis.com/mediapipe-models/pose_landmarker/"
    "pose_landmarker_{model}/float16/latest/pose_landmarker_{model}.task"
)
MODELS_DIR = Path(__file__).resolve().parent / ".models"
FACE_REDACT_INDICES: frozenset[int] = frozenset(range(1, 11))
REDACTED_LANDMARK: dict[str, int | float] = {"x": 0, "y": 0, "z": 0, "visibility": 0}

LIME_BGR: tuple[int, int, int] = (0, 255, 198)
CYAN_BGR: tuple[int, int, int] = (255, 225, 56)
DARK_BGR: tuple[int, int, int] = (11, 9, 7)
WHITE_BGR: tuple[int, int, int] = (255, 255, 255)

DEFAULT_POSE_CONNECTIONS: tuple[tuple[int, int], ...] = (
    (0, 1), (1, 2), (2, 3), (3, 7),
    (0, 4), (4, 5), (5, 6), (6, 8),
    (9, 10),
    (11, 12), (11, 23), (12, 24), (23, 24),
    (11, 13), (13, 15), (15, 17), (15, 19), (15, 21), (17, 19),
    (12, 14), (14, 16), (16, 18), (16, 20), (16, 22), (18, 20),
    (23, 25), (25, 27), (27, 29), (27, 31), (29, 31),
    (24, 26), (26, 28), (28, 30), (28, 32), (30, 32),
)


def _get_field(landmark: Any, key: str, default: float = 0.0) -> float:
    if isinstance(landmark, dict):
        value = landmark.get(key, default)
    else:
        value = getattr(landmark, key, default)
    if value is None:
        return default
    return float(value)


def redact(landmarks: Sequence[Any]) -> list[dict[str, int | float]]:
    """Round landmarks to 4 decimals and zero out face indices 1..10 (nose 0 kept)."""
    redacted: list[dict[str, int | float]] = []
    for idx, lm in enumerate(landmarks):
        if idx in FACE_REDACT_INDICES:
            redacted.append(dict(REDACTED_LANDMARK))
            continue
        x = round(_get_field(lm, "x", 0.0), 4)
        y = round(_get_field(lm, "y", 0.0), 4)
        z = round(_get_field(lm, "z", 0.0), 4)
        v = round(_get_field(lm, "visibility", 0.0), 4)
        redacted.append(
            {
                "x": 0 if x == 0 else x,
                "y": 0 if y == 0 else y,
                "z": 0 if z == 0 else z,
                "visibility": 0 if v == 0 else v,
            }
        )
    return redacted


def resample_indices(src_fps: float, n_src: int, target_fps: float) -> list[int]:
    """Return strictly increasing source frame indices resampled to target_fps."""
    if n_src <= 0 or src_fps <= 0 or target_fps <= 0:
        return []
    if target_fps >= src_fps:
        return list(range(n_src))
    indices: list[int] = []
    step = src_fps / target_fps
    k = 0
    while True:
        idx = int(round(k * step))
        if idx >= n_src:
            break
        if not indices or idx > indices[-1]:
            indices.append(idx)
        k += 1
    return indices


def connections_without_face(
    connections: Iterable[tuple[int, int] | Any],
) -> list[tuple[int, int]]:
    """Filter pose bone connections, dropping any edge touching indices 1..10."""
    filtered: list[tuple[int, int]] = []
    for conn in connections:
        if hasattr(conn, "start") and hasattr(conn, "end"):
            a, b = int(conn.start), int(conn.end)
        else:
            a, b = int(conn[0]), int(conn[1])
        if a in FACE_REDACT_INDICES or b in FACE_REDACT_INDICES:
            continue
        filtered.append((a, b))
    return filtered


def ensure_model(model: str) -> Path:
    """Ensure the requested MediaPipe PoseLandmarker .task file exists locally."""
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    model_path = MODELS_DIR / f"pose_landmarker_{model}.task"
    if model_path.exists() and model_path.stat().st_size > 0:
        return model_path
    url = MODEL_URL_TEMPLATE.format(model=model)
    tmp_path = model_path.with_suffix(".task.tmp")
    print(f"Downloading pose landmarker model ({model}) to {model_path}...")
    try:
        with urllib.request.urlopen(url, timeout=60) as resp, tmp_path.open("wb") as fh:
            shutil.copyfileobj(resp, fh)
        tmp_path.replace(model_path)
    except Exception:
        if tmp_path.exists():
            tmp_path.unlink()
        raise
    return model_path


def _resolve_pose_connections(mp: Any, mp_vision: Any) -> list[tuple[int, int]]:
    try:
        raw = mp_vision.PoseLandmarksConnections.POSE_LANDMARKS
        return connections_without_face(raw)
    except AttributeError:
        pass
    try:
        raw = mp.solutions.pose.POSE_CONNECTIONS
        return connections_without_face(raw)
    except AttributeError:
        pass
    return connections_without_face(DEFAULT_POSE_CONNECTIONS)


def _apply_orientation(
    cv2: Any, frame: Any, orientation_meta: float, auto_rotated: bool
) -> Any:
    if auto_rotated:
        return frame
    angle = int(round(orientation_meta)) % 360
    if angle == 90:
        return cv2.rotate(frame, cv2.ROTATE_90_CLOCKWISE)
    if angle == 180:
        return cv2.rotate(frame, cv2.ROTATE_180)
    if angle == 270:
        return cv2.rotate(frame, cv2.ROTATE_90_COUNTERCLOCKWISE)
    return frame


def _draw_overlay(
    cv2: Any,
    frame: Any,
    landmarks: Sequence[dict[str, int | float]] | None,
    connections: Sequence[tuple[int, int]],
    kept_index: int,
    timestamp_ms: int,
) -> Any:
    canvas = frame.copy()
    h, w = canvas.shape[:2]

    if landmarks is not None:
        points: dict[int, tuple[int, int]] = {}
        for idx, lm in enumerate(landmarks):
            if idx in FACE_REDACT_INDICES:
                continue
            if float(lm.get("visibility", 0.0)) < 0.5:
                continue
            px = int(round(float(lm["x"]) * w))
            py = int(round(float(lm["y"]) * h))
            points[idx] = (px, py)

        for a, b in connections:
            if a in points and b in points:
                cv2.line(canvas, points[a], points[b], LIME_BGR, 4, cv2.LINE_AA)

        for pt in points.values():
            cv2.circle(canvas, pt, 8, DARK_BGR, -1, cv2.LINE_AA)
            cv2.circle(canvas, pt, 6, CYAN_BGR, -1, cv2.LINE_AA)

    font = cv2.FONT_HERSHEY_DUPLEX
    scale = max(0.45, min(w, h) / 1080.0 * 0.72)
    thickness = max(1, int(round(scale * 1.8)))
    line1 = "PITCHIQ  |  LIVE POSE"
    line2 = f"FRAME {kept_index:04d}  |  t={timestamp_ms / 1000.0:.1f} s"
    (w1, h1), _ = cv2.getTextSize(line1, font, scale, thickness)
    (w2, h2), b2 = cv2.getTextSize(line2, font, scale, thickness)
    pad_x = max(10, int(round(14 * scale / 0.72)))
    pad_y = max(8, int(round(12 * scale / 0.72)))
    gap = max(6, int(round(10 * scale / 0.72)))
    margin = max(12, int(round(20 * scale / 0.72)))
    box_w = min(w - margin, max(w1, w2) + 2 * pad_x)
    box_h = min(h - margin, h1 + h2 + gap + 2 * pad_y + b2)
    x1, y1 = margin, margin
    x2, y2 = min(w, x1 + box_w), min(h, y1 + box_h)
    if x2 > x1 and y2 > y1:
        roi = canvas[y1:y2, x1:x2]
        dark_patch = roi.copy()
        dark_patch[:] = DARK_BGR
        cv2.addWeighted(dark_patch, 0.70, roi, 0.30, 0.0, dst=roi)
    cv2.putText(canvas, line1, (x1 + pad_x, y1 + pad_y + h1), font, scale, WHITE_BGR, thickness, cv2.LINE_AA)
    cv2.putText(canvas, line2, (x1 + pad_x, y1 + pad_y + h1 + gap + h2), font, scale, WHITE_BGR, thickness, cv2.LINE_AA)

    wm_scale = max(0.45, scale * 0.85)
    wm_thick = max(1, int(round(wm_scale * 1.8)))
    wm_text = "pitchiq"
    (wm_w, wm_h), _ = cv2.getTextSize(wm_text, font, wm_scale, wm_thick)
    wm_x = max(8, w - margin - wm_w)
    wm_y = max(wm_h + 8, h - margin)
    cv2.putText(canvas, wm_text, (wm_x, wm_y), font, wm_scale, LIME_BGR, wm_thick, cv2.LINE_AA)
    return canvas


def extract_pose(
    input_path: Path,
    out_dir: Path,
    name: str,
    target_fps: float = 30.0,
    model: str = "full",
    no_video: bool = False,
) -> int:
    import cv2
    import mediapipe as mp
    from mediapipe.tasks import python as mp_python
    from mediapipe.tasks.python import vision as mp_vision

    if target_fps <= 0:
        print(f"Error: --fps must be > 0, got {target_fps}", file=sys.stderr)
        return 1

    cap = cv2.VideoCapture(str(input_path))
    if not cap.isOpened():
        print(f"Error: cannot open input video: {input_path}", file=sys.stderr)
        return 1

    auto_rotated = False
    if hasattr(cv2, "CAP_PROP_ORIENTATION_AUTO"):
        try:
            cap.set(cv2.CAP_PROP_ORIENTATION_AUTO, 1)
            auto_rotated = cap.get(cv2.CAP_PROP_ORIENTATION_AUTO) == 1
        except Exception:
            auto_rotated = False

    orientation_meta = 0.0
    if hasattr(cv2, "CAP_PROP_ORIENTATION_META"):
        orientation_meta = float(cap.get(cv2.CAP_PROP_ORIENTATION_META) or 0.0)

    raw_fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
    src_fps = raw_fps if math.isfinite(raw_fps) and raw_fps > 0 else float(target_fps)

    model_path = ensure_model(model)
    connections = _resolve_pose_connections(mp, mp_vision)

    base_options = mp_python.BaseOptions(model_asset_path=str(model_path))
    options = mp_vision.PoseLandmarkerOptions(
        base_options=base_options,
        running_mode=mp_vision.RunningMode.VIDEO,
        num_poses=1,
    )

    out_dir.mkdir(parents=True, exist_ok=True)
    json_path = out_dir / f"{name}.pose.json"
    video_path = out_dir / f"{name}.ar.mp4"
    tmp_video_path = out_dir / f".{name}.ar.tmp.mp4"

    writer: Any = None
    frames_read = 0
    frames_kept = 0
    frames_with_pose = 0
    image_width = 0
    image_height = 0
    pose_frames: list[dict[str, Any]] = []

    downsample = src_fps > float(target_fps) + 1e-3
    src_period_ms = 1000.0 / src_fps
    target_period_ms = 1000.0 / float(target_fps)
    half_src_tol_ms = 0.5 * src_period_ms
    next_keep_ms = 0.0
    t0_ms: float | None = None
    last_src_ms = -1.0
    last_kept_ts_ms: int | None = None

    try:
        with mp_vision.PoseLandmarker.create_from_options(options) as landmarker:
            while True:
                ok, frame = cap.read()
                if not ok or frame is None:
                    break

                raw_pos_ms = float(cap.get(cv2.CAP_PROP_POS_MSEC))
                if t0_ms is None:
                    t0_ms = raw_pos_ms if math.isfinite(raw_pos_ms) and raw_pos_ms >= 0 else 0.0
                    rel_ms = 0.0
                else:
                    candidate_ms = raw_pos_ms - t0_ms if math.isfinite(raw_pos_ms) else -1.0
                    if candidate_ms > last_src_ms:
                        rel_ms = candidate_ms
                    else:
                        rel_ms = frames_read * src_period_ms
                last_src_ms = rel_ms
                src_idx = frames_read
                frames_read += 1

                if downsample and src_idx > 0:
                    if rel_ms + half_src_tol_ms < next_keep_ms:
                        continue
                    while next_keep_ms <= rel_ms + half_src_tol_ms:
                        next_keep_ms += target_period_ms
                elif downsample:
                    next_keep_ms = target_period_ms

                upright = _apply_orientation(cv2, frame, orientation_meta, auto_rotated)
                h, w = upright.shape[:2]
                if image_width == 0:
                    image_width = int(w)
                    image_height = int(h)
                    if not no_video:
                        fourcc = cv2.VideoWriter_fourcc(*"mp4v")
                        writer = cv2.VideoWriter(
                            str(tmp_video_path),
                            fourcc,
                            float(target_fps),
                            (image_width, image_height),
                        )
                        if not writer.isOpened():
                            print(
                                f"Error: failed to open VideoWriter for {tmp_video_path}",
                                file=sys.stderr,
                            )
                            return 1

                ts_ms = 0 if last_kept_ts_ms is None else max(last_kept_ts_ms + 1, int(round(rel_ms)))
                last_kept_ts_ms = ts_ms

                rgb = cv2.cvtColor(upright, cv2.COLOR_BGR2RGB)
                mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
                result = landmarker.detect_for_video(mp_image, ts_ms)

                redacted_landmarks: list[dict[str, int | float]] | None = None
                if result.pose_landmarks:
                    redacted_landmarks = redact(result.pose_landmarks[0])
                    pose_frames.append({"timestampMs": ts_ms, "landmarks": redacted_landmarks})
                    frames_with_pose += 1

                if writer is not None:
                    annotated = _draw_overlay(
                        cv2, upright, redacted_landmarks, connections, frames_kept, ts_ms
                    )
                    writer.write(annotated)

                frames_kept += 1
    finally:
        cap.release()
        if writer is not None:
            writer.release()

    if frames_read == 0 or frames_kept == 0:
        if tmp_video_path.exists():
            tmp_video_path.unlink()
        print(f"Error: no frames could be read from {input_path}", file=sys.stderr)
        return 1

    detection_rate = (frames_with_pose / frames_kept) * 100.0
    fps_out: int | float = int(target_fps) if float(target_fps).is_integer() else target_fps
    payload = {
        "version": 1,
        "name": name,
        "fps": fps_out,
        "durationMs": last_kept_ts_ms or 0,
        "imageWidth": image_width,
        "imageHeight": image_height,
        "frames": pose_frames,
    }
    json_text = json.dumps(payload, separators=(",", ":"))
    json_path.write_text(json_text, encoding="utf-8")
    json_size_kb = json_path.stat().st_size / 1024.0

    video_note = ""
    if not no_video and tmp_video_path.exists():
        ffmpeg_bin = shutil.which("ffmpeg")
        if ffmpeg_bin:
            try:
                subprocess.run(
                    [
                        ffmpeg_bin,
                        "-y",
                        "-i",
                        str(tmp_video_path),
                        "-c:v",
                        "libx264",
                        "-pix_fmt",
                        "yuv420p",
                        "-movflags",
                        "+faststart",
                        "-an",
                        str(video_path),
                    ],
                    check=True,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                )
                tmp_video_path.unlink()
            except subprocess.CalledProcessError:
                tmp_video_path.replace(video_path)
                video_note = "Note: ffmpeg H.264 re-encode failed; kept mp4v video."
        else:
            tmp_video_path.replace(video_path)
            video_note = "Note: ffmpeg not found on PATH; kept mp4v video."

    print(f"Frames read:      {frames_read}")
    print(f"Frames kept:      {frames_kept}")
    print(f"Frames with pose: {frames_with_pose}")
    print(f"Detection rate:   {detection_rate:.1f}%")
    print(f"Pose JSON:        {json_path} ({json_size_kb:.1f} KB)")
    if not no_video:
        print(f"AR video:         {video_path}")
    if video_note:
        print(video_note)

    if detection_rate < 20.0:
        print(
            f"Error: pose detection rate {detection_rate:.1f}% is below 20% minimum.",
            file=sys.stderr,
        )
        return 1

    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Extract MediaPipe PoseLandmarker JSON and AR overlay video."
    )
    parser.add_argument("input", type=Path, help="Input .mp4 or .mov video path.")
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=Path("demo/clips"),
        help="Output directory (default: demo/clips).",
    )
    parser.add_argument(
        "--name",
        type=str,
        default=None,
        help="Clip name prefix (default: input filename stem).",
    )
    parser.add_argument(
        "--fps",
        type=float,
        default=30.0,
        help="Target output FPS (default: 30).",
    )
    parser.add_argument(
        "--model",
        choices=("full", "heavy", "lite"),
        default="full",
        help="MediaPipe pose landmarker model variant (default: full).",
    )
    parser.add_argument(
        "--no-video",
        action="store_true",
        help="Skip writing the AR overlay MP4.",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    clip_name = args.name if args.name else args.input.stem
    return extract_pose(
        input_path=args.input,
        out_dir=args.out_dir,
        name=clip_name,
        target_fps=args.fps,
        model=args.model,
        no_video=args.no_video,
    )


if __name__ == "__main__":
    raise SystemExit(main())
