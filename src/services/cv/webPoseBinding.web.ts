/**
 * Web live-camera binding (DD-WEB-LIVE). The ONLY file that references the browser pose library.
 * It lives in a `.web.ts` platform file and loads the library with a lazy `import()`, so the native
 * bundle never contains it and Expo Go never crashes (FAIL-1).
 *
 * Privacy: frames stay in the browser. The camera stream feeds a <video> element and the pose
 * landmarker only; nothing is recorded, uploaded or kept. Face landmarks 1-10 are zeroed here and
 * again by toPoseFrame -> sanitizePoseFrame (same path as the native binding). Pose only: no face,
 * hand or segmentation outputs are created.
 */
import { PRIVACY_REDACTED_LANDMARKS } from '../../types/contracts';
import type { RawPoseResult } from './poseFrame';

/** Pinned: runtime assets come from the official CDNs, never committed to the repo. */
export const TASKS_VISION_VERSION = '0.10.21';
export const WASM_BASE_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${TASKS_VISION_VERSION}/wasm`;
export const POSE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
/** Processing cap (requirement 6): ~20 fps keeps an iPhone 12-class phone responsive. */
export const WEB_POSE_MAX_FPS = 20;

const MS_PER_SECOND = 1000;
const LANDMARK_TOTAL = 33;
const IDEAL_WIDTH = 640;
const IDEAL_HEIGHT = 480;

export type WebPoseError = 'permission_denied' | 'camera_error';
export type WebCameraFacing = 'front' | 'back';

/* ───────────────────────── structural types (no DOM lib coupling in tests) ───────────────────────── */

interface TrackLike {
  stop(): void;
}
export interface StreamLike {
  getTracks(): TrackLike[];
}
export interface MediaDevicesLike {
  getUserMedia(constraints: unknown): Promise<StreamLike>;
}
export interface VideoLike {
  srcObject: unknown;
  videoWidth: number;
  videoHeight: number;
  readyState: number;
  muted: boolean;
  playsInline: boolean;
  play(): Promise<void> | void;
  pause(): void;
  setAttribute?(name: string, value: string): void;
  requestVideoFrameCallback?(cb: (now: number) => void): number;
  cancelVideoFrameCallback?(handle: number): void;
}

interface LandmarkLike {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}
interface LandmarkerLike {
  close?(): void;
  detectForVideo(
    video: VideoLike,
    timestampMs: number,
  ): { landmarks?: ReadonlyArray<ReadonlyArray<LandmarkLike>> };
}

export interface FrameScheduler {
  request(cb: (nowMs: number) => void): unknown;
  cancel(handle: unknown): void;
}

/* ───────────────────────── pure helpers ───────────────────────── */

/** Browser can open a camera and run WebAssembly (needs https or localhost for getUserMedia). */
export function isWebPoseAvailable(): boolean {
  const g = globalThis as {
    navigator?: { mediaDevices?: { getUserMedia?: unknown } };
    WebAssembly?: unknown;
  };
  return (
    typeof g.navigator?.mediaDevices?.getUserMedia === 'function' &&
    typeof g.WebAssembly === 'object'
  );
}

/** Map a getUserMedia / playback failure to the provider's native error vocabulary. */
export function mapWebCameraError(err: unknown): WebPoseError {
  const name =
    typeof err === 'object' && err !== null && 'name' in err
      ? String((err as { name: unknown }).name)
      : '';
  return name === 'NotAllowedError' ||
    name === 'PermissionDeniedError' ||
    name === 'SecurityError'
    ? 'permission_denied'
    : 'camera_error';
}

export function cameraConstraints(facing: WebCameraFacing): unknown {
  return {
    audio: false,
    video: {
      facingMode: { ideal: facing === 'front' ? 'user' : 'environment' },
      width: { ideal: IDEAL_WIDTH },
      height: { ideal: IDEAL_HEIGHT },
    },
  };
}

/**
 * Library landmarks (normalized, MediaPipe order) -> RawPoseResult. Returns null when the model saw
 * nobody (or an unexpected shape). Face joints 1-10 are zeroed before leaving this file.
 */
export function toWebRawPoseResult(
  landmarks: ReadonlyArray<LandmarkLike> | undefined,
  timestampMs: number,
  imageWidth: number,
  imageHeight: number,
): RawPoseResult | null {
  if (!landmarks || landmarks.length !== LANDMARK_TOTAL) return null;
  return {
    landmarks: landmarks.map((p, i) =>
      PRIVACY_REDACTED_LANDMARKS.includes(i) || !p
        ? { x: 0, y: 0, z: 0, visibility: 0 }
        : { x: p.x, y: p.y, z: p.z, visibility: p.visibility ?? 0 },
    ),
    timestampMs,
    imageWidth,
    imageHeight,
  };
}

/** Decides whether a callback timestamp is due; skips frames to stay at or under maxFps. */
export function createThrottle(maxFps: number): (nowMs: number) => boolean {
  const interval = MS_PER_SECOND / maxFps;
  // A hair of slack so a 60 Hz source yields every 3rd frame (20 fps), not every 4th.
  const slack = 1;
  let last = -Infinity;
  return (nowMs) => {
    if (nowMs - last < interval - slack) return false;
    last = nowMs;
    return true;
  };
}

/* ───────────────────────── model loading ───────────────────────── */

type Delegate = 'GPU' | 'CPU';
const landmarkers = new Map<Delegate, Promise<LandmarkerLike>>();
/** Set once GPU inference has failed on this device: later sessions go straight to CPU. */
let gpuBroken = false;
/** VIDEO mode needs strictly increasing timestamps for the lifetime of a (cached, shared) landmarker. */
const lastTsByLandmarker = new WeakMap<object, number>();

type VisionLib = typeof import('@mediapipe/tasks-vision');
/** Lazy so Metro splits tasks-vision into its own async chunk; Jest (no ESM) swaps it via the hook. */
let loadVisionLib: () => Promise<VisionLib> = () => import('@mediapipe/tasks-vision');

/** Test hook: replace the library loader (null restores the real lazy import). */
export function setVisionLibLoaderForTests(loader: (() => Promise<unknown>) | null): void {
  loadVisionLib = loader
    ? (loader as () => Promise<VisionLib>)
    : () => import('@mediapipe/tasks-vision');
  landmarkers.clear();
  gpuBroken = false;
}

async function createLandmarker(delegate: Delegate): Promise<LandmarkerLike> {
  const lib = await loadVisionLib();
  const fileset = await lib.FilesetResolver.forVisionTasks(WASM_BASE_URL);
  return (await lib.PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: POSE_MODEL_URL, delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
  })) as unknown as LandmarkerLike;
}

function getLandmarker(delegate: Delegate): Promise<LandmarkerLike> {
  let p = landmarkers.get(delegate);
  if (!p) {
    p = createLandmarker(delegate);
    landmarkers.set(delegate, p);
    // A failed load must not poison later attempts.
    p.catch(() => landmarkers.delete(delegate));
  }
  return p;
}

/** Test hook: forget cached landmarkers. */
export function resetWebPoseCache(): void {
  landmarkers.clear();
  gpuBroken = false;
}

/** GPU first, CPU fallback. Resolves with the landmarker and the delegate actually in use. */
export async function loadPoseLandmarker(): Promise<{
  landmarker: LandmarkerLike;
  delegate: Delegate;
}> {
  if (gpuBroken) return { landmarker: await getLandmarker('CPU'), delegate: 'CPU' };
  try {
    return { landmarker: await getLandmarker('GPU'), delegate: 'GPU' };
  } catch {
    return { landmarker: await getLandmarker('CPU'), delegate: 'CPU' };
  }
}

/** Fire-and-forget warm-up so the model is usually cached by the time the user taps Start. */
export function preloadWebPose(): void {
  if (!isWebPoseAvailable()) return;
  loadPoseLandmarker().catch(() => undefined);
}

/* ───────────────────────── session ───────────────────────── */

export interface WebPoseSessionOptions {
  video: VideoLike;
  facing: WebCameraFacing;
  onResult: (raw: RawPoseResult) => void;
  onError: (error: WebPoseError) => void;
  onStatus?: (status: 'loading' | 'ready') => void;
  maxFps?: number;
  /** Injection points for tests; default to the browser. */
  mediaDevices?: MediaDevicesLike;
  scheduler?: FrameScheduler;
  now?: () => number;
}

export interface WebPoseSession {
  stop(): void;
}

function defaultScheduler(video: VideoLike): FrameScheduler {
  if (typeof video.requestVideoFrameCallback === 'function') {
    return {
      request: (cb) => video.requestVideoFrameCallback!((now) => cb(now)),
      cancel: (h) => video.cancelVideoFrameCallback?.(h as number),
    };
  }
  const g = globalThis as unknown as {
    requestAnimationFrame: (cb: (t: number) => void) => number;
    cancelAnimationFrame: (h: number) => void;
  };
  return {
    request: (cb) => g.requestAnimationFrame((t) => cb(t)),
    cancel: (h) => g.cancelAnimationFrame(h as number),
  };
}

/**
 * Opens the camera into `video`, loads the model, then feeds throttled landmarks to onResult until
 * stop(). stop() is idempotent, halts the loop, and releases every camera track. Nothing is called
 * after stop().
 */
export function startWebPoseSession(opts: WebPoseSessionOptions): WebPoseSession {
  const { video } = opts;
  const now = opts.now ?? (() => globalThis.performance.now());
  let stopped = false;
  let stream: StreamLike | null = null;
  let handle: unknown;
  let scheduler: FrameScheduler | null = null;

  const release = () => {
    if (stream) {
      for (const t of stream.getTracks()) t.stop();
      stream = null;
    }
    try {
      video.pause();
    } catch {
      // element may already be detached
    }
    video.srcObject = null;
  };

  const fail = (error: WebPoseError) => {
    if (stopped) return;
    stopped = true;
    if (scheduler && handle !== undefined) scheduler.cancel(handle);
    release();
    opts.onError(error);
  };

  const run = async () => {
    const devices =
      opts.mediaDevices ??
      (globalThis as { navigator?: { mediaDevices?: MediaDevicesLike } }).navigator?.mediaDevices;
    if (!devices) return fail('camera_error');

    opts.onStatus?.('loading');
    // Camera first (the permission prompt is the long pole), model load in parallel.
    const cameraP = devices.getUserMedia(cameraConstraints(opts.facing));
    const modelP = loadPoseLandmarker();
    modelP.catch(() => undefined); // surfaced below; avoid an unhandled rejection if camera fails first

    let s: StreamLike;
    try {
      s = await cameraP;
    } catch (err) {
      return fail(mapWebCameraError(err));
    }
    if (stopped) {
      for (const t of s.getTracks()) t.stop();
      return undefined;
    }
    stream = s;

    // iOS Safari: playsinline + muted are required for inline autoplay.
    video.muted = true;
    video.playsInline = true;
    video.setAttribute?.('playsinline', 'true');
    video.setAttribute?.('muted', 'true');
    video.srcObject = s;
    try {
      await video.play();
    } catch (err) {
      return fail(mapWebCameraError(err));
    }
    if (stopped) return undefined;

    let loaded: Awaited<typeof modelP>;
    try {
      loaded = await modelP;
    } catch {
      return fail('camera_error');
    }
    if (stopped) return undefined;
    let { landmarker } = loaded;
    let delegate = loaded.delegate;

    scheduler = opts.scheduler ?? defaultScheduler(video);
    const due = createThrottle(opts.maxFps ?? WEB_POSE_MAX_FPS);
    let lastTs = -Infinity; // timestamp of the latest detect() call, used for the emitted frame
    let announced = false;
    let switching = false;

    const detect = (): ReturnType<LandmarkerLike['detectForVideo']> | null => {
      const ts = Math.max(now(), (lastTsByLandmarker.get(landmarker) ?? -Infinity) + 1);
      lastTsByLandmarker.set(landmarker, ts);
      lastTs = ts;
      try {
        return landmarker.detectForVideo(video, ts);
      } catch {
        return null;
      }
    };

    const tick = (nowMs: number) => {
      if (stopped) return;
      handle = scheduler!.request(tick);
      if (video.readyState < 2 || !(video.videoWidth > 0) || !(video.videoHeight > 0)) return;
      if (switching || !due(nowMs)) return;
      const result = detect();
      if (result === null && delegate === 'GPU') {
        // GPU delegate can fail at first inference on some phones: drop to CPU once, forget the broken
        // GPU landmarker, and skip frames until the CPU one is ready.
        delegate = 'CPU';
        switching = true;
        gpuBroken = true;
        landmarkers.delete('GPU');
        try {
          landmarker.close?.(); // free the broken GPU landmarker's WebGL/WASM resources
        } catch {
          // already unusable
        }
        getLandmarker('CPU')
          .then((l) => {
            landmarker = l;
            switching = false;
          })
          .catch(() => fail('camera_error'));
        return;
      }
      if (result === null) return;
      if (!announced) {
        announced = true;
        opts.onStatus?.('ready');
      }
      const raw = toWebRawPoseResult(
        result.landmarks?.[0],
        lastTs,
        video.videoWidth,
        video.videoHeight,
      );
      if (raw) opts.onResult(raw);
    };
    handle = scheduler.request(tick);
    return undefined;
  };

  run().catch(() => fail('camera_error'));

  return {
    stop(): void {
      if (stopped) {
        // fail() already released everything
        return;
      }
      stopped = true;
      if (scheduler && handle !== undefined) scheduler.cancel(handle);
      release();
    },
  };
}
