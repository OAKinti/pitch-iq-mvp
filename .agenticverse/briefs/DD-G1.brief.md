# DD-G1 — scripts/extract-pose.py (offline MediaPipe → pose clip JSON + AR film MP4)

Write ONE new file: `scripts/extract-pose.py` (and nothing else). Python 3.12, run as:
`uv run --python 3.12 --with mediapipe --with opencv-python --with numpy scripts/extract-pose.py <input.mp4|.mov> [--out-dir demo/clips] [--name toe_taps] [--fps 30] [--model full|heavy|lite] [--no-video]`

## Purpose
PitchIQ is a soccer coaching app. For the demo, we film a player on an iPhone, extract body pose on the laptop, and (a) bundle the pose JSON into the app to drive the real drill engine + skeleton overlay ("Film Mode"), and (b) produce a standalone "AR film" MP4 with the skeleton burned in for the projector.

## Requirements
1. Use the MediaPipe Tasks **PoseLandmarker** in VIDEO running mode (`mediapipe.tasks.python.vision.PoseLandmarker`, `RunningMode.VIDEO`, `detect_for_video(mp_image, timestamp_ms)`), num_poses=1. Download the model `.task` file on first run to `scripts/.models/pose_landmarker_<model>.task` from `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_<model>/float16/latest/pose_landmarker_<model>.task` (urllib, no extra deps); reuse if present.
2. Read the video with OpenCV. Honour rotation metadata (`cv2.CAP_PROP_ORIENTATION_AUTO` / check `CAP_PROP_ORIENTATION_META`) so iPhone portrait clips are upright. Resample to `--fps` (default 30) by timestamp (skip frames when the source is 60 fps). Timestamps are clip-relative ms starting at 0, strictly increasing integers.
3. For each kept frame with a detected pose: 33 landmarks with normalized x, y (0..1), z, visibility (0..1; use `visibility` attr, default 0). Round to 4 decimals. **Privacy rule:** landmarks at indices 1–10 (face) must be written as `{"x":0,"y":0,"z":0,"visibility":0}`. Index 0 (nose) is kept. Frames with no pose are skipped (not written).
4. Output JSON `<out-dir>/<name>.pose.json` (compact, no indentation):
```json
{ "version": 1, "name": "<name>", "fps": 30, "durationMs": <last kept source timestamp>,
  "imageWidth": <upright width px>, "imageHeight": <upright height px>,
  "frames": [ { "timestampMs": 0, "landmarks": [ {"x":..,"y":..,"z":..,"visibility":..} x33 ] }, ... ] }
```
5. Unless `--no-video`: write `<out-dir>/<name>.ar.mp4` — the upright source frames at `--fps` with an overlay:
   - Bones (MediaPipe POSE_CONNECTIONS, **excluding any connection that touches indices 1–10**) in lime `#C6FF00` (BGR (0,255,198)), 4 px, anti-aliased; joints as filled circles in cyan `#38E1FF` (BGR (255,225,56)) radius 6 with a 2 px dark ring `#07090B`. Skip landmarks with visibility < 0.5.
   - A HUD strip top-left: semi-transparent dark box with monospace-looking text `PITCHIQ  ·  LIVE POSE` and below it `FRAME nnnn  ·  t=ss.s s` in white; bottom-right small `pitchiq` watermark in lime.
   - Frames without a pose are still written (no skeleton) so the film keeps its timing.
   - Encode with `cv2.VideoWriter` fourcc `mp4v`; then, if `ffmpeg` is on PATH, re-encode to H.264 yuv420p `-movflags +faststart` (`<name>.ar.mp4`, delete temp); if not, keep mp4v and print a note.
6. Print a summary: frames read, frames kept, frames with pose, detection rate %, output paths, JSON size KB. Exit code 1 with a clear message if the input can't be opened or detection rate < 20 %.
7. Pure functions worth isolating (keep them module-level for later testing): `redact(landmarks)`, `resample_indices(src_fps, n_src, target_fps)`, `connections_without_face(connections)`.
8. `if __name__ == "__main__":` argparse main. Type hints. No other files. No network calls except the one-time model download.

## Don'ts
No changes outside `scripts/extract-pose.py`. Don't add requirements files. Don't print or store anything about the person except landmarks.
