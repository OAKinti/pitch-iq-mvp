import { LANDMARK_COUNT } from '../../types/contracts';
import type { RawPoseResult } from './poseFrame';

export interface PoseClip {
  readonly name: string;
  readonly fps: number;
  readonly durationMs: number;
  readonly imageWidth: number;
  readonly imageHeight: number;
  /** Sorted by timestampMs ascending, strictly increasing, clip-relative (first >= 0). */
  readonly frames: ReadonlyArray<RawPoseResult>;
}

export const MAX_FRAMES_PER_STEP = 90;

export interface ClipCursor {
  next(videoTimeMs: number): RawPoseResult[];
  reset(): void;
}

const SEEK_BACK_THRESHOLD_MS = 250;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isPositiveFinite(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function parseLandmark(raw: unknown): RawPoseResult['landmarks'][number] | null {
  if (!isRecord(raw)) return null;
  if (!isFiniteNumber(raw.x) || !isFiniteNumber(raw.y) || !isFiniteNumber(raw.z)) {
    return null;
  }
  if (raw.visibility === undefined) {
    return { x: raw.x, y: raw.y, z: raw.z };
  }
  if (!isFiniteNumber(raw.visibility)) return null;
  return { x: raw.x, y: raw.y, z: raw.z, visibility: raw.visibility };
}

/** Validate unknown JSON clip payload. Returns null on any structural or numeric violation. */
export function parsePoseClip(json: unknown): PoseClip | null {
  if (!isRecord(json)) return null;
  if (json.version !== 1) return null;
  if (typeof json.name !== 'string') return null;
  if (
    !isPositiveFinite(json.fps) ||
    !isPositiveFinite(json.durationMs) ||
    !isPositiveFinite(json.imageWidth) ||
    !isPositiveFinite(json.imageHeight)
  ) {
    return null;
  }
  if (!Array.isArray(json.frames) || json.frames.length === 0) return null;

  const frames: RawPoseResult[] = [];
  let prevTs = -Infinity;

  for (const rawFrame of json.frames) {
    if (!isRecord(rawFrame)) return null;
    if (!isFiniteNumber(rawFrame.timestampMs)) return null;
    if (rawFrame.timestampMs < 0 || rawFrame.timestampMs <= prevTs) return null;
    if (!Array.isArray(rawFrame.landmarks) || rawFrame.landmarks.length !== LANDMARK_COUNT) {
      return null;
    }

    const landmarks: Array<{ x: number; y: number; z: number; visibility?: number }> = [];
    for (const rawLm of rawFrame.landmarks) {
      const lm = parseLandmark(rawLm);
      if (!lm) return null;
      landmarks.push(lm);
    }

    prevTs = rawFrame.timestampMs;
    frames.push({
      landmarks,
      timestampMs: rawFrame.timestampMs,
      imageWidth: json.imageWidth,
      imageHeight: json.imageHeight,
    });
  }

  return {
    name: json.name,
    fps: json.fps,
    durationMs: json.durationMs,
    imageWidth: json.imageWidth,
    imageHeight: json.imageHeight,
    frames,
  };
}

/** Create a playback cursor that yields clip frames in (lastVideoTimeMs, videoTimeMs]. */
export function createClipCursor(clip: PoseClip): ClipCursor {
  const frameIntervalMs = Math.round(1000 / clip.fps);
  // Loop stride covers the last frame even if durationMs under-reports it, so re-stamped
  // timestamps stay strictly increasing across loops.
  const lastFrameMs = clip.frames[clip.frames.length - 1]?.timestampMs ?? 0;
  const loopStrideMs = Math.max(clip.durationMs, lastFrameMs) + frameIntervalMs;
  let lastVideoTimeMs = -Infinity;
  let loopOffsetMs = 0;

  return {
    next(videoTimeMs: number): RawPoseResult[] {
      if (!isFiniteNumber(videoTimeMs) || videoTimeMs < 0) {
        return [];
      }

      if (videoTimeMs < lastVideoTimeMs - SEEK_BACK_THRESHOLD_MS) {
        loopOffsetMs += loopStrideMs;
        lastVideoTimeMs = -Infinity;
      }

      if (videoTimeMs <= lastVideoTimeMs) {
        return [];
      }

      const lower = lastVideoTimeMs;
      lastVideoTimeMs = videoTimeMs;

      const due: RawPoseResult[] = [];
      for (const frame of clip.frames) {
        if (frame.timestampMs > lower && frame.timestampMs <= videoTimeMs) {
          due.push(frame);
        }
      }

      const sliced =
        due.length > MAX_FRAMES_PER_STEP ? due.slice(due.length - MAX_FRAMES_PER_STEP) : due;

      return sliced.map((frame) => ({
        landmarks: frame.landmarks,
        timestampMs: frame.timestampMs + loopOffsetMs,
        imageWidth: clip.imageWidth,
        imageHeight: clip.imageHeight,
      }));
    },
    reset(): void {
      lastVideoTimeMs = -Infinity;
      loopOffsetMs = 0;
    },
  };
}
