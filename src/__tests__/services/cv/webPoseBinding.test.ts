import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { LANDMARK_COUNT, PRIVACY_REDACTED_LANDMARKS } from '../../../types/contracts';
import { toPoseFrame } from '../../../services/cv/poseFrame';

const mockCreate = jest.fn();
const mockForVision = jest.fn(() => Promise.resolve({ wasm: true }));
import * as web from '../../../services/cv/webPoseBinding.web';

const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r));
};

function lm(i: number) {
  return { x: 0.2 + i / 100, y: 0.3, z: 0.05, visibility: 0.9 };
}
const fullPose = () => Array.from({ length: LANDMARK_COUNT }, (_, i) => lm(i));

function makeStream() {
  const track = { stop: jest.fn() };
  return { track, stream: { getTracks: () => [track] } };
}

function makeVideo(over: Record<string, unknown> = {}): any {
  return {
    srcObject: null as unknown,
    videoWidth: 480,
    videoHeight: 640,
    readyState: 4,
    muted: false,
    playsInline: false,
    play: jest.fn(() => Promise.resolve()),
    pause: jest.fn(),
    setAttribute: jest.fn(),
    ...over,
  };
}

function manualScheduler() {
  let cb: ((t: number) => void) | null = null;
  let next = 1;
  return {
    scheduler: {
      request: jest.fn((fn: (t: number) => void) => {
        cb = fn;
        return next++;
      }),
      cancel: jest.fn(() => {
        cb = null;
      }),
    },
    fire(t: number) {
      const f = cb;
      cb = null;
      f?.(t);
    },
    pending: () => cb !== null,
  };
}

beforeEach(() => {
  web.setVisionLibLoaderForTests(() =>
    Promise.resolve({
      FilesetResolver: { forVisionTasks: (...a: unknown[]) => (mockForVision as any)(...a) },
      PoseLandmarker: { createFromOptions: (...a: unknown[]) => mockCreate(...a) },
    }),
  );
  web.resetWebPoseCache();
  mockCreate.mockReset();
  mockForVision.mockClear();
});

describe('availability + error mapping', () => {
  const g = globalThis as Record<string, unknown>;
  const saved = { navigator: g.navigator, WebAssembly: g.WebAssembly };
  afterEach(() => {
    g.navigator = saved.navigator;
    g.WebAssembly = saved.WebAssembly;
  });

  it('needs getUserMedia and WebAssembly', () => {
    g.navigator = { mediaDevices: { getUserMedia: () => undefined } };
    g.WebAssembly = {};
    expect(web.isWebPoseAvailable()).toBe(true);
    g.navigator = { mediaDevices: undefined }; // non-secure context
    expect(web.isWebPoseAvailable()).toBe(false);
    g.navigator = { mediaDevices: { getUserMedia: () => undefined } };
    g.WebAssembly = undefined;
    expect(web.isWebPoseAvailable()).toBe(false);
    g.navigator = undefined;
    expect(web.isWebPoseAvailable()).toBe(false);
  });

  it('maps permission failures vs everything else', () => {
    for (const name of ['NotAllowedError', 'PermissionDeniedError', 'SecurityError']) {
      expect(web.mapWebCameraError({ name })).toBe('permission_denied');
    }
    for (const name of ['NotFoundError', 'NotReadableError', 'OverconstrainedError', 'AbortError']) {
      expect(web.mapWebCameraError({ name })).toBe('camera_error');
    }
    expect(web.mapWebCameraError(new Error('x'))).toBe('camera_error');
    expect(web.mapWebCameraError(null)).toBe('camera_error');
    expect(web.mapWebCameraError('boom')).toBe('camera_error');
  });

  it('requests front = user, back = environment, never audio', () => {
    const f = web.cameraConstraints('front') as any;
    const r = web.cameraConstraints('back') as any;
    expect(f.audio).toBe(false);
    expect(f.video.facingMode).toEqual({ ideal: 'user' });
    expect(r.video.facingMode).toEqual({ ideal: 'environment' });
  });

  it('pins the CDN assets to the same version as the package', () => {
    const pkg = JSON.parse(readFileSync(join(__dirname, '../../../../package.json'), 'utf8'));
    expect(pkg.dependencies['@mediapipe/tasks-vision']).toBe(web.TASKS_VISION_VERSION);
    expect(web.WASM_BASE_URL).toContain(`tasks-vision@${web.TASKS_VISION_VERSION}/wasm`);
    expect(web.POSE_MODEL_URL).toContain('pose_landmarker_lite');
  });
});

describe('landmark mapping + face redaction', () => {
  it('zeroes face joints 1-10 and keeps the body', () => {
    const raw = web.toWebRawPoseResult(fullPose(), 100, 480, 640)!;
    expect(raw.landmarks).toHaveLength(LANDMARK_COUNT);
    for (const i of PRIVACY_REDACTED_LANDMARKS) {
      expect(raw.landmarks[i]).toEqual({ x: 0, y: 0, z: 0, visibility: 0 });
    }
    expect(raw.landmarks[0]).toEqual(lm(0)); // nose is joint 0, kept like native
    expect(raw.landmarks[27]).toEqual(lm(27));
    expect(raw.imageWidth).toBe(480);
    expect(raw.timestampMs).toBe(100);
  });

  it('survives toPoseFrame with redaction intact (same path as native)', () => {
    const raw = web.toWebRawPoseResult(fullPose(), 100, 480, 640)!;
    const frame = toPoseFrame(raw, 0)!;
    expect(frame.source).toBe('mediapipe');
    for (const i of PRIVACY_REDACTED_LANDMARKS) expect(frame.landmarks[i]!.visibility).toBe(0);
    expect(frame.landmarks[25]!.visibility).toBeCloseTo(0.9);
  });

  it('defaults missing visibility to 0 and rejects wrong shapes', () => {
    const pts = fullPose().map((p) => ({ x: p.x, y: p.y, z: p.z }));
    expect(web.toWebRawPoseResult(pts, 1, 2, 3)!.landmarks[20]!.visibility).toBe(0);
    expect(web.toWebRawPoseResult(undefined, 1, 2, 3)).toBeNull();
    expect(web.toWebRawPoseResult([], 1, 2, 3)).toBeNull();
    expect(web.toWebRawPoseResult(fullPose().slice(0, 20), 1, 2, 3)).toBeNull();
  });

  it('tolerates a hole in the array', () => {
    const pts: any[] = fullPose();
    pts[15] = undefined;
    expect(web.toWebRawPoseResult(pts, 1, 2, 3)!.landmarks[15]).toEqual({
      x: 0,
      y: 0,
      z: 0,
      visibility: 0,
    });
  });
});

describe('createThrottle', () => {
  it('turns a 60 Hz source into ~20 fps', () => {
    const due = web.createThrottle(20);
    let passed = 0;
    for (let i = 0; i < 60; i++) if (due(i * (1000 / 60))) passed += 1;
    expect(passed).toBeGreaterThanOrEqual(19);
    expect(passed).toBeLessThanOrEqual(21);
  });
  it('passes a slow source through untouched', () => {
    const due = web.createThrottle(20);
    expect([0, 100, 200, 300].map(due)).toEqual([true, true, true, true]);
  });
});

describe('loadPoseLandmarker', () => {
  it('uses the GPU delegate with pinned assets, VIDEO mode, one pose', async () => {
    const lmk = { detectForVideo: jest.fn() };
    mockCreate.mockResolvedValue(lmk);
    const r = await web.loadPoseLandmarker();
    expect(r.delegate).toBe('GPU');
    expect(r.landmarker).toBe(lmk);
    expect(mockForVision).toHaveBeenCalledWith(web.WASM_BASE_URL);
    expect(mockCreate).toHaveBeenCalledWith(
      { wasm: true },
      {
        baseOptions: { modelAssetPath: web.POSE_MODEL_URL, delegate: 'GPU' },
        runningMode: 'VIDEO',
        numPoses: 1,
      },
    );
  });

  it('falls back to CPU when GPU creation fails, and caches', async () => {
    const cpu = { detectForVideo: jest.fn() };
    mockCreate.mockImplementation((_f: unknown, o: any) =>
      o.baseOptions.delegate === 'GPU' ? Promise.reject(new Error('no gl')) : Promise.resolve(cpu),
    );
    const r = await web.loadPoseLandmarker();
    expect(r.delegate).toBe('CPU');
    expect(r.landmarker).toBe(cpu);
    await web.loadPoseLandmarker();
    expect(mockCreate).toHaveBeenCalledTimes(3); // GPU fail (re-tried), CPU cached
  });

  it('rejects when both delegates fail and does not poison later attempts', async () => {
    mockCreate.mockRejectedValue(new Error('offline'));
    await expect(web.loadPoseLandmarker()).rejects.toThrow('offline');
    mockCreate.mockResolvedValue({ detectForVideo: jest.fn() });
    await expect(web.loadPoseLandmarker()).resolves.toMatchObject({ delegate: 'GPU' });
  });

  it('preloadWebPose is a no-op without camera support and swallows load errors', async () => {
    const g = globalThis as Record<string, unknown>;
    const saved = { navigator: g.navigator, WebAssembly: g.WebAssembly };
    g.navigator = {};
    web.preloadWebPose();
    expect(mockCreate).not.toHaveBeenCalled();
    g.navigator = { mediaDevices: { getUserMedia: () => undefined } };
    g.WebAssembly = {};
    mockCreate.mockRejectedValue(new Error('offline'));
    expect(() => web.preloadWebPose()).not.toThrow();
    await flush();
    g.navigator = saved.navigator;
    g.WebAssembly = saved.WebAssembly;
  });
});

describe('startWebPoseSession lifecycle', () => {
  function setup(over: { detect?: jest.Mock; getUserMedia?: jest.Mock; video?: any } = {}) {
    const { track, stream } = makeStream();
    const detect =
      over.detect ?? jest.fn(() => ({ landmarks: [fullPose()] }));
    mockCreate.mockResolvedValue({ detectForVideo: detect });
    const video = over.video ?? makeVideo();
    const sched = manualScheduler();
    const getUserMedia = over.getUserMedia ?? jest.fn(() => Promise.resolve(stream));
    const onResult = jest.fn();
    const onError = jest.fn();
    const onStatus = jest.fn();
    let clock = 1000;
    const session = web.startWebPoseSession({
      video,
      facing: 'front',
      onResult,
      onError,
      onStatus,
      mediaDevices: { getUserMedia },
      scheduler: sched.scheduler,
      now: () => clock,
    });
    return {
      session,
      track,
      detect,
      video,
      sched,
      getUserMedia,
      onResult,
      onError,
      onStatus,
      setClock: (v: number) => {
        clock = v;
      },
    };
  }

  it('opens the camera inline + muted, loads, reports ready, and streams throttled frames', async () => {
    const s = setup();
    expect(s.onStatus).toHaveBeenCalledWith('loading');
    await flush();
    expect(s.getUserMedia).toHaveBeenCalledWith(web.cameraConstraints('front'));
    expect(s.video.muted).toBe(true);
    expect(s.video.playsInline).toBe(true);
    expect(s.video.setAttribute).toHaveBeenCalledWith('playsinline', 'true');
    expect(s.video.play).toHaveBeenCalled();
    expect(s.sched.pending()).toBe(true);

    // 60 Hz callbacks for one second -> about 20 delivered
    for (let i = 0; i < 60; i++) {
      s.setClock(1000 + i * 17);
      s.sched.fire(i * (1000 / 60));
    }
    expect(s.onStatus).toHaveBeenLastCalledWith('ready');
    const n = s.onResult.mock.calls.length;
    expect(n).toBeGreaterThanOrEqual(19);
    expect(n).toBeLessThanOrEqual(21);
    const stamps = s.onResult.mock.calls.map((c) => c[0].timestampMs as number);
    expect([...stamps].sort((a, b) => a - b)).toEqual(stamps);
    expect(new Set(stamps).size).toBe(stamps.length);
    const first = s.onResult.mock.calls[0]![0];
    expect(first.imageWidth).toBe(480);
    expect(first.imageHeight).toBe(640);
    for (const i of PRIVACY_REDACTED_LANDMARKS) expect(first.landmarks[i].visibility).toBe(0);
  });

  it('keeps detection timestamps strictly increasing even if the clock stalls', async () => {
    const s = setup();
    await flush();
    s.setClock(5000);
    s.sched.fire(0);
    s.sched.fire(100);
    s.sched.fire(200);
    const ts = s.detect.mock.calls.map((c) => c[1] as number);
    expect(ts).toEqual([5000, 5001, 5002]);
  });

  it('skips frames while the video has no data or no pose is found', async () => {
    const s = setup();
    await flush();
    s.video.readyState = 1;
    s.sched.fire(0);
    expect(s.detect).not.toHaveBeenCalled();
    s.video.readyState = 4;
    s.video.videoWidth = 0;
    s.sched.fire(100);
    expect(s.detect).not.toHaveBeenCalled();
    s.video.videoWidth = 480;
    s.detect.mockReturnValueOnce({ landmarks: [] });
    s.sched.fire(200);
    expect(s.detect).toHaveBeenCalledTimes(1);
    expect(s.onResult).not.toHaveBeenCalled();
  });

  it('stop() halts the loop, releases every track, clears the video and is idempotent', async () => {
    const s = setup();
    await flush();
    s.sched.fire(0);
    const delivered = s.onResult.mock.calls.length;
    s.session.stop();
    s.session.stop();
    expect(s.track.stop).toHaveBeenCalledTimes(1);
    expect(s.video.pause).toHaveBeenCalled();
    expect(s.video.srcObject).toBeNull();
    expect(s.sched.scheduler.cancel).toHaveBeenCalled();
    s.sched.fire(500); // late callback must be inert
    expect(s.onResult).toHaveBeenCalledTimes(delivered);
    expect(s.onError).not.toHaveBeenCalled();
  });

  it('stop() before the camera answers still stops the late stream', async () => {
    let resolveCam: (v: unknown) => void = () => undefined;
    const { track, stream } = makeStream();
    const s = setup({ getUserMedia: jest.fn(() => new Promise((r) => (resolveCam = r))) });
    s.session.stop();
    resolveCam(stream);
    await flush();
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(s.video.play).not.toHaveBeenCalled();
    expect(s.onResult).not.toHaveBeenCalled();
  });

  it('stop() while the model is loading never starts the loop', async () => {
    let resolveModel: (v: unknown) => void = () => undefined;
    mockCreate.mockImplementation(() => new Promise((r) => (resolveModel = r)));
    const { stream, track } = makeStream();
    const sched = manualScheduler();
    const session = web.startWebPoseSession({
      video: makeVideo(),
      facing: 'back',
      onResult: jest.fn(),
      onError: jest.fn(),
      mediaDevices: { getUserMedia: () => Promise.resolve(stream) },
      scheduler: sched.scheduler,
    });
    await flush();
    session.stop();
    resolveModel({ detectForVideo: jest.fn() });
    await flush();
    expect(sched.scheduler.request).not.toHaveBeenCalled();
    expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it('maps a denied permission and releases nothing it never got', async () => {
    const s = setup({
      getUserMedia: jest.fn(() => Promise.reject({ name: 'NotAllowedError' })),
    });
    await flush();
    expect(s.onError).toHaveBeenCalledWith('permission_denied');
    expect(s.onError).toHaveBeenCalledTimes(1);
    expect(s.video.play).not.toHaveBeenCalled();
  });

  it('maps a missing/busy camera to camera_error', async () => {
    const s = setup({
      getUserMedia: jest.fn(() => Promise.reject({ name: 'NotReadableError' })),
    });
    await flush();
    expect(s.onError).toHaveBeenCalledWith('camera_error');
  });

  it('reports camera_error when there is no mediaDevices at all', async () => {
    const g = globalThis as Record<string, unknown>;
    const saved = g.navigator;
    g.navigator = {};
    const onError = jest.fn();
    web.startWebPoseSession({
      video: makeVideo(),
      facing: 'front',
      onResult: jest.fn(),
      onError,
    });
    await flush();
    g.navigator = saved;
    expect(onError).toHaveBeenCalledWith('camera_error');
  });

  it('fails with camera_error and frees the camera when playback is refused', async () => {
    const video = makeVideo({ play: jest.fn(() => Promise.reject({ name: 'NotAllowedError' })) });
    const s = setup({ video });
    await flush();
    expect(s.onError).toHaveBeenCalledWith('permission_denied');
    expect(s.track.stop).toHaveBeenCalled();
    s.session.stop(); // after fail: no double release, no throw
    expect(s.track.stop).toHaveBeenCalledTimes(1);
  });

  it('fails with camera_error and frees the camera when the model cannot load', async () => {
    mockCreate.mockRejectedValue(new Error('offline'));
    const { stream, track } = makeStream();
    const onError = jest.fn();
    web.startWebPoseSession({
      video: makeVideo(),
      facing: 'front',
      onResult: jest.fn(),
      onError,
      mediaDevices: { getUserMedia: () => Promise.resolve(stream) },
      scheduler: manualScheduler().scheduler,
    });
    await flush();
    expect(onError).toHaveBeenCalledWith('camera_error');
    expect(track.stop).toHaveBeenCalled();
  });

  it('does not report a model failure twice when the camera also failed', async () => {
    mockCreate.mockRejectedValue(new Error('offline'));
    const onError = jest.fn();
    web.startWebPoseSession({
      video: makeVideo(),
      facing: 'front',
      onResult: jest.fn(),
      onError,
      mediaDevices: { getUserMedia: () => Promise.reject({ name: 'NotAllowedError' }) },
    });
    await flush();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith('permission_denied');
  });

  it('drops to the CPU landmarker once when GPU inference throws', async () => {
    const gpuDetect = jest.fn(() => {
      throw new Error('gpu lost');
    });
    const cpuDetect = jest.fn(() => ({ landmarks: [fullPose()] }));
    mockCreate.mockImplementation((_f: unknown, o: any) =>
      Promise.resolve({
        detectForVideo: o.baseOptions.delegate === 'GPU' ? gpuDetect : cpuDetect,
      }),
    );
    const { stream } = makeStream();
    const sched = manualScheduler();
    const onResult = jest.fn();
    const onError = jest.fn();
    web.startWebPoseSession({
      video: makeVideo(),
      facing: 'front',
      onResult,
      onError,
      mediaDevices: { getUserMedia: () => Promise.resolve(stream) },
      scheduler: sched.scheduler,
      now: (() => {
        let t = 0;
        return () => (t += 100);
      })(),
    });
    await flush();
    sched.fire(0); // GPU throws -> switch
    await flush();
    sched.fire(100);
    sched.fire(200);
    expect(gpuDetect).toHaveBeenCalledTimes(1);
    expect(cpuDetect).toHaveBeenCalled();
    expect(onResult).toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it('keeps skipping (no error) when the CPU landmarker also throws', async () => {
    const detect = jest.fn(() => {
      throw new Error('bad frame');
    });
    mockCreate.mockResolvedValue({ detectForVideo: detect });
    const { stream } = makeStream();
    const sched = manualScheduler();
    const onError = jest.fn();
    web.startWebPoseSession({
      video: makeVideo(),
      facing: 'front',
      onResult: jest.fn(),
      onError,
      mediaDevices: { getUserMedia: () => Promise.resolve(stream) },
      scheduler: sched.scheduler,
    });
    await flush();
    sched.fire(0); // GPU throws -> switch to CPU
    await flush(); // CPU landmarker now active
    for (let i = 1; i < 6; i++) sched.fire(i * 100);
    await flush();
    expect(detect).toHaveBeenCalledTimes(6); // 1 GPU + 5 CPU frames, every CPU throw skipped
    expect(onError).not.toHaveBeenCalled();
  });

  it('reports camera_error when the CPU fallback cannot be created', async () => {
    mockCreate.mockImplementation((_f: unknown, o: any) =>
      o.baseOptions.delegate === 'GPU'
        ? Promise.resolve({
            detectForVideo: () => {
              throw new Error('gpu lost');
            },
          })
        : Promise.reject(new Error('no cpu')),
    );
    const { stream } = makeStream();
    const sched = manualScheduler();
    const onError = jest.fn();
    web.startWebPoseSession({
      video: makeVideo(),
      facing: 'front',
      onResult: jest.fn(),
      onError,
      mediaDevices: { getUserMedia: () => Promise.resolve(stream) },
      scheduler: sched.scheduler,
    });
    await flush();
    sched.fire(0);
    await flush();
    expect(onError).toHaveBeenCalledWith('camera_error');
  });
});

describe('default frame scheduling', () => {
  it('prefers requestVideoFrameCallback when the video has it', async () => {
    const { stream } = makeStream();
    mockCreate.mockResolvedValue({ detectForVideo: () => ({ landmarks: [fullPose()] }) });
    let cb: ((n: number) => void) | null = null;
    const video = makeVideo({
      requestVideoFrameCallback: jest.fn((f: (n: number) => void) => {
        cb = f;
        return 7;
      }),
      cancelVideoFrameCallback: jest.fn(),
    });
    const onResult = jest.fn();
    const session = web.startWebPoseSession({
      video,
      facing: 'front',
      onResult,
      onError: jest.fn(),
      mediaDevices: { getUserMedia: () => Promise.resolve(stream) },
    });
    await flush();
    expect(video.requestVideoFrameCallback).toHaveBeenCalled();
    (cb as unknown as (n: number) => void)(0);
    expect(onResult).toHaveBeenCalledTimes(1);
    session.stop();
    expect(video.cancelVideoFrameCallback).toHaveBeenCalledWith(expect.any(Number));
  });

  it('falls back to requestAnimationFrame', async () => {
    const { stream } = makeStream();
    mockCreate.mockResolvedValue({ detectForVideo: () => ({ landmarks: [fullPose()] }) });
    const g = globalThis as Record<string, unknown>;
    const saved = { raf: g.requestAnimationFrame, caf: g.cancelAnimationFrame };
    let cb: ((t: number) => void) | null = null;
    g.requestAnimationFrame = jest.fn((f: (t: number) => void) => {
      cb = f;
      return 3;
    });
    g.cancelAnimationFrame = jest.fn();
    const onResult = jest.fn();
    const session = web.startWebPoseSession({
      video: makeVideo(),
      facing: 'front',
      onResult,
      onError: jest.fn(),
      mediaDevices: { getUserMedia: () => Promise.resolve(stream) },
    });
    await flush();
    (cb as unknown as (t: number) => void)(0);
    expect(onResult).toHaveBeenCalledTimes(1);
    session.stop();
    expect(g.cancelAnimationFrame).toHaveBeenCalledWith(3);
    g.requestAnimationFrame = saved.raf;
    g.cancelAnimationFrame = saved.caf;
  });
});

describe('SEC-3 (web)', () => {
  function walk(dir: string, out: string[]): string[] {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) {
        if (name !== '__tests__' && name !== 'node_modules') walk(p, out);
      } else if (/\.(ts|tsx)$/.test(name)) out.push(p);
    }
    return out;
  }
  const src = join(__dirname, '..', '..', '..');
  const files = walk(src, []);

  it('only the web binding references the browser pose library', () => {
    const refs = files
      .filter((f) => readFileSync(f, 'utf8').includes('@mediapipe/tasks-vision'))
      .map((f) => relative(src, f).replace(/\\/g, '/'));
    expect(refs).toEqual(['services/cv/webPoseBinding.web.ts']);
  });

  it('creates no face, hand or segmentation tasks', () => {
    const s = readFileSync(join(src, 'services/cv/webPoseBinding.web.ts'), 'utf8');
    expect(s).not.toMatch(/FaceLandmarker|FaceDetector|HandLandmarker|ImageSegmenter/);
  });

  it('never uploads or records the stream', () => {
    const s = readFileSync(join(src, 'services/cv/webPoseBinding.web.ts'), 'utf8');
    expect(s).not.toMatch(/MediaRecorder|fetch\(|XMLHttpRequest|sendBeacon|toDataURL|WebSocket/);
  });
});

describe('GPU inference failure', () => {
  it('pauses detection while the CPU landmarker loads and sends later sessions straight to CPU', async () => {
    const gpuDetect = jest.fn(() => {
      throw new Error('gpu lost');
    });
    const cpuDetect = jest.fn(() => ({ landmarks: [fullPose()] }));
    let releaseCpu: (v: unknown) => void = () => undefined;
    mockCreate.mockImplementation((_f: unknown, o: any) =>
      o.baseOptions.delegate === 'GPU'
        ? Promise.resolve({ detectForVideo: gpuDetect })
        : new Promise((res) => {
            releaseCpu = () => res({ detectForVideo: cpuDetect });
          }),
    );
    const sched = manualScheduler();
    let t = 0;
    web.startWebPoseSession({
      video: makeVideo(),
      facing: 'front',
      onResult: jest.fn(),
      onError: jest.fn(),
      mediaDevices: { getUserMedia: () => Promise.resolve(makeStream().stream) },
      scheduler: sched.scheduler,
      now: () => (t += 100),
    });
    await flush();
    sched.fire(0); // GPU throws -> switch begins, CPU still loading
    sched.fire(100);
    sched.fire(200);
    expect(gpuDetect).toHaveBeenCalledTimes(1); // no retries on the broken GPU landmarker
    await flush(); // CPU creation is now pending (not resolved)
    sched.fire(300);
    expect(gpuDetect).toHaveBeenCalledTimes(1);
    expect(cpuDetect).not.toHaveBeenCalled();
    releaseCpu(undefined);
    await flush();
    sched.fire(400);
    expect(cpuDetect).toHaveBeenCalledTimes(1);

    mockCreate.mockClear();
    await expect(web.loadPoseLandmarker()).resolves.toMatchObject({ delegate: 'CPU' });
    expect(mockCreate).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      baseOptions: expect.objectContaining({ delegate: 'GPU' }),
    }));
  });
});

describe('VIDEO-mode timestamps across sessions', () => {
  it('stay strictly increasing on a shared landmarker even if the clock repeats', async () => {
    const seen: number[] = [];
    const detect = jest.fn((_v: unknown, ts: number) => {
      seen.push(ts);
      return { landmarks: [fullPose()] };
    });
    const close = jest.fn();
    mockCreate.mockResolvedValue({ detectForVideo: detect, close });
    const run = async () => {
      const sched = manualScheduler();
      const s = web.startWebPoseSession({
        video: makeVideo(),
        facing: 'front',
        onResult: jest.fn(),
        onError: jest.fn(),
        mediaDevices: { getUserMedia: () => Promise.resolve(makeStream().stream) },
        scheduler: sched.scheduler,
        now: () => 1000, // frozen clock
      });
      await flush();
      sched.fire(0);
      sched.fire(100);
      s.stop();
    };
    await run();
    await run(); // second session reuses the cached landmarker
    expect(seen).toHaveLength(4);
    for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeGreaterThan(seen[i - 1]!);
    expect(close).not.toHaveBeenCalled();
  });

  it('closes the broken GPU landmarker when inference fails', async () => {
    const close = jest.fn();
    mockCreate.mockImplementation((_f: unknown, o: any) =>
      Promise.resolve(
        o.baseOptions.delegate === 'GPU'
          ? { detectForVideo: () => { throw new Error('gpu lost'); }, close }
          : { detectForVideo: () => ({ landmarks: [fullPose()] }) },
      ),
    );
    const sched = manualScheduler();
    web.startWebPoseSession({
      video: makeVideo(),
      facing: 'front',
      onResult: jest.fn(),
      onError: jest.fn(),
      mediaDevices: { getUserMedia: () => Promise.resolve(makeStream().stream) },
      scheduler: sched.scheduler,
    });
    await flush();
    sched.fire(0);
    expect(close).toHaveBeenCalledTimes(1);
  });
});
