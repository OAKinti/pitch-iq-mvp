import type { PoseFrame } from '../../types/contracts';

/** MediaPipe POSE_CONNECTIONS restricted to body joints 11-32 (face 0-10 never drawn; SEC-2). */
export const SKELETON_BONES: readonly (readonly [number, number])[] = [
  [11, 12],
  [11, 13],
  [13, 15],
  [15, 17],
  [15, 19],
  [15, 21],
  [17, 19],
  [12, 14],
  [14, 16],
  [16, 18],
  [16, 20],
  [16, 22],
  [18, 20],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [27, 29],
  [29, 31],
  [27, 31],
  [24, 26],
  [26, 28],
  [28, 30],
  [30, 32],
  [28, 32],
];

const FIRST_BODY_JOINT = 11;
const DEFAULT_MIN_VISIBILITY = 0.5;

export interface ProjectedJoint {
  readonly index: number;
  readonly x: number;
  readonly y: number;
}
export interface ProjectedBone {
  readonly from: number;
  readonly to: number;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
}
export interface ProjectedSkeleton {
  readonly joints: readonly ProjectedJoint[];
  readonly bones: readonly ProjectedBone[];
}

const EMPTY: ProjectedSkeleton = { joints: [], bones: [] };

export type FitMode = 'cover' | 'contain';
export interface FitTransform {
  readonly scale: number;
  readonly offsetX: number;
  readonly offsetY: number;
}

/**
 * Scale + offsets that map source pixels (the camera/video frame) into the view box, exactly like
 * CSS `object-fit` / `contentFit`: `cover` fills and crops, `contain` letterboxes. Pure.
 */
export function computeFit(
  src: { width: number; height: number },
  view: { width: number; height: number },
  fit: FitMode = 'cover',
): FitTransform | null {
  if (!(src.width > 0) || !(src.height > 0) || !(view.width > 0) || !(view.height > 0)) return null;
  const sx = view.width / src.width;
  const sy = view.height / src.height;
  const scale = fit === 'cover' ? Math.max(sx, sy) : Math.min(sx, sy);
  return {
    scale,
    offsetX: (view.width - src.width * scale) / 2,
    offsetY: (view.height - src.height * scale) / 2,
  };
}

/**
 * Projects normalized landmarks into view pixels using the same fit as the video underneath
 * (`cover` for the live camera, `contain` for letterboxed film). Only joints 11-32 with visibility >= minVisibility are emitted. Pure.
 */
export function projectSkeleton(
  frame: PoseFrame,
  view: { width: number; height: number },
  opts: { minVisibility?: number; mirrored?: boolean; fit?: FitMode } = {},
): ProjectedSkeleton {
  const iw = frame.imageWidth;
  const ih = frame.imageHeight;
  const t = computeFit({ width: iw, height: ih }, view, opts.fit ?? 'cover');
  if (!t) return EMPTY;
  const minVis = opts.minVisibility ?? DEFAULT_MIN_VISIBILITY;
  const mirrored = opts.mirrored ?? false;
  const s = t.scale;
  const ox = t.offsetX;
  const oy = t.offsetY;

  const byIndex = new Map<number, ProjectedJoint>();
  frame.landmarks.forEach((lm, index) => {
    // `!(v >= min)` fails closed: NaN visibility on an unsanitized frame is never projected (SEC-2).
    if (index < FIRST_BODY_JOINT || !(lm.visibility >= minVis)) return;
    byIndex.set(index, {
      index,
      x: (mirrored ? 1 - lm.x : lm.x) * iw * s + ox,
      y: lm.y * ih * s + oy,
    });
  });

  const bones: ProjectedBone[] = [];
  for (const [from, to] of SKELETON_BONES) {
    const a = byIndex.get(from);
    const b = byIndex.get(to);
    if (a && b) bones.push({ from, to, x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  }
  return { joints: [...byIndex.values()], bones };
}

/* ───────────────────────── One-Euro smoothing ───────────────────────── */

const MS_PER_SECOND = 1000;
/** Normalized-coordinate tuning: still joints are calmed (3 Hz), fast feet pass almost raw. */
const MIN_CUTOFF_HZ = 3;
const SPEED_BETA = 30;
const DERIVATIVE_CUTOFF_HZ = 1;
/** A gap this long (or a backwards clock) restarts the filter instead of gliding across it. */
const RESET_GAP_MS = 500;

function alphaFor(cutoffHz: number, dtS: number): number {
  const tau = 1 / (2 * Math.PI * cutoffHz);
  return 1 / (1 + tau / dtS);
}

interface AxisState {
  x: number;
  dx: number;
}

function stepAxis(st: AxisState, raw: number, dtS: number): number {
  const dRaw = (raw - st.x) / dtS;
  st.dx += alphaFor(DERIVATIVE_CUTOFF_HZ, dtS) * (dRaw - st.dx);
  const cutoff = MIN_CUTOFF_HZ + SPEED_BETA * Math.abs(st.dx);
  st.x += alphaFor(cutoff, dtS) * (raw - st.x);
  return st.x;
}

export type FrameSmoother = (frame: PoseFrame) => PoseFrame;

/**
 * One-Euro filter per landmark axis (adaptive cutoff: heavier smoothing when still, almost none
 * when moving fast, so there is under one frame of lag on fast feet). Returns a new PoseFrame with
 * the same shape; visibility/z are untouched. Stateful closure, but pure in its inputs (time comes
 * from frame.timestampMs).
 */
export function createFrameSmoother(): FrameSmoother {
  let lastTs = -Infinity;
  let states: AxisState[] | null = null;
  let lastIn: PoseFrame | null = null;
  let lastOut: PoseFrame | null = null;
  const step = (frame: PoseFrame): PoseFrame => {
    const dtMs = frame.timestampMs - lastTs;
    const fresh =
      !states || states.length !== frame.landmarks.length * 2 || !(dtMs > 0) || dtMs > RESET_GAP_MS;
    if (fresh || !states) {
      states = frame.landmarks.flatMap((lm) => [
        { x: lm.x, dx: 0 },
        { x: lm.y, dx: 0 },
      ]);
      lastTs = frame.timestampMs;
      return frame;
    }
    const dtS = dtMs / MS_PER_SECOND;
    lastTs = frame.timestampMs;
    const st = states;
    return {
      ...frame,
      landmarks: frame.landmarks.map((lm, i) => ({
        ...lm,
        x: stepAxis(st[i * 2] as AxisState, lm.x, dtS),
        y: stepAxis(st[i * 2 + 1] as AxisState, lm.y, dtS),
      })),
    };
  };
  // Idempotent per frame object: React may render (and run useMemo) twice for the same frame
  // (StrictMode, concurrent retries); a repeat must not reset or advance the filter state.
  return (frame) => {
    if (frame === lastIn && lastOut) return lastOut;
    lastIn = frame;
    lastOut = step(frame);
    return lastOut;
  };
}
