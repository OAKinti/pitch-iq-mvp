import {
  LANDMARK_COUNT,
  PRIVACY_REDACTED_LANDMARKS,
  type PoseFrame,
} from '../../../types/contracts';
import {
  MAX_FRAMES_PER_STEP,
  createClipCursor,
  createMediapipePoseSource,
  parsePoseClip,
  selectPoseSource,
  type PoseClock,
} from '../../../services/cv';

function makeLandmarks(withVisibility = true) {
  return Array.from({ length: LANDMARK_COUNT }, (_, i) => ({
    x: 0.1 + i * 0.01,
    y: 0.2 + i * 0.01,
    z: -0.05,
    ...(withVisibility ? { visibility: 0.95 } : {}),
  }));
}

function makeClipJson(frameCount = 10, fps = 30, withVisibility = true) {
  const frames = Array.from({ length: frameCount }, (_, i) => ({
    timestampMs: Math.round((i * 1000) / fps),
    landmarks: makeLandmarks(withVisibility),
  }));
  return {
    version: 1,
    name: 'ball-mastery-clip',
    fps,
    durationMs: Math.round((frameCount * 1000) / fps),
    imageWidth: 1280,
    imageHeight: 720,
    frames,
  };
}

function makeFakeClock(): PoseClock {
  let now = 1000;
  let nextId = 1;
  return {
    setInterval: () => nextId++,
    clearInterval: () => {},
    now: () => {
      now += 10;
      return now;
    },
  };
}

describe('parsePoseClip', () => {
  it('parses a valid clip and attaches clip dimensions to every frame', () => {
    const clip = parsePoseClip(makeClipJson(10, 30));
    expect(clip).not.toBeNull();
    expect(clip?.name).toBe('ball-mastery-clip');
    expect(clip?.fps).toBe(30);
    expect(clip?.frames).toHaveLength(10);
    expect(clip?.frames[0]?.imageWidth).toBe(1280);
    expect(clip?.frames[0]?.imageHeight).toBe(720);
    expect(clip?.frames[9]?.timestampMs).toBe(300);
  });

  it('accepts landmarks when optional visibility is omitted', () => {
    const clip = parsePoseClip(makeClipJson(3, 30, false));
    expect(clip).not.toBeNull();
    expect(clip?.frames[0]?.landmarks[0]?.visibility).toBeUndefined();
  });

  it('rejects non-object root values and wrong version or name', () => {
    expect(parsePoseClip(null)).toBeNull();
    expect(parsePoseClip('clip')).toBeNull();
    expect(parsePoseClip([])).toBeNull();
    expect(parsePoseClip({ ...makeClipJson(), version: 2 })).toBeNull();
    expect(parsePoseClip({ ...makeClipJson(), name: 42 })).toBeNull();
  });

  it('rejects non-positive or non-finite metadata numbers', () => {
    const base = makeClipJson();
    for (const key of ['fps', 'durationMs', 'imageWidth', 'imageHeight'] as const) {
      expect(parsePoseClip({ ...base, [key]: 0 })).toBeNull();
      expect(parsePoseClip({ ...base, [key]: -5 })).toBeNull();
      expect(parsePoseClip({ ...base, [key]: Number.NaN })).toBeNull();
      expect(parsePoseClip({ ...base, [key]: Number.POSITIVE_INFINITY })).toBeNull();
      expect(parsePoseClip({ ...base, [key]: '30' })).toBeNull();
    }
  });

  it('rejects missing, empty, or malformed frames', () => {
    const base = makeClipJson(2);
    expect(parsePoseClip({ ...base, frames: [] })).toBeNull();
    expect(parsePoseClip({ ...base, frames: 'nope' })).toBeNull();
    expect(parsePoseClip({ ...base, frames: [null] })).toBeNull();
    expect(parsePoseClip({ ...base, frames: [{ timestampMs: Number.NaN, landmarks: makeLandmarks() }] })).toBeNull();
    expect(parsePoseClip({ ...base, frames: [{ timestampMs: -1, landmarks: makeLandmarks() }] })).toBeNull();
  });

  it('rejects non-increasing frame timestamps', () => {
    const base = makeClipJson(2);
    const equal = [
      { timestampMs: 10, landmarks: makeLandmarks() },
      { timestampMs: 10, landmarks: makeLandmarks() },
    ];
    const decreasing = [
      { timestampMs: 20, landmarks: makeLandmarks() },
      { timestampMs: 10, landmarks: makeLandmarks() },
    ];
    expect(parsePoseClip({ ...base, frames: equal })).toBeNull();
    expect(parsePoseClip({ ...base, frames: decreasing })).toBeNull();
  });

  it('rejects wrong landmark counts and non-finite landmark numbers', () => {
    const base = makeClipJson(1);
    expect(
      parsePoseClip({ ...base, frames: [{ timestampMs: 0, landmarks: makeLandmarks().slice(0, 32) }] }),
    ).toBeNull();
    expect(parsePoseClip({ ...base, frames: [{ timestampMs: 0, landmarks: 'bad' }] })).toBeNull();

    const badLmRecord = makeLandmarks();
    (badLmRecord as unknown[])[0] = null;
    expect(parsePoseClip({ ...base, frames: [{ timestampMs: 0, landmarks: badLmRecord }] })).toBeNull();

    const badCoord = makeLandmarks();
    badCoord[0] = { x: Number.NaN, y: 0.2, z: 0, visibility: 0.9 };
    expect(parsePoseClip({ ...base, frames: [{ timestampMs: 0, landmarks: badCoord }] })).toBeNull();

    const badVis = makeLandmarks();
    badVis[0] = { x: 0.1, y: 0.2, z: 0, visibility: Number.POSITIVE_INFINITY };
    expect(parsePoseClip({ ...base, frames: [{ timestampMs: 0, landmarks: badVis }] })).toBeNull();
  });
});

describe('createClipCursor', () => {
  it('steps in order, includes exact boundary, and ignores non-advancing time', () => {
    const clip = parsePoseClip(makeClipJson(10, 30))!;
    const cursor = createClipCursor(clip);

    expect(cursor.next(-5)).toEqual([]);
    expect(cursor.next(Number.NaN)).toEqual([]);

    const step0 = cursor.next(0);
    expect(step0.map((f) => f.timestampMs)).toEqual([0]);
    expect(step0[0]?.imageWidth).toBe(1280);
    expect(step0[0]?.imageHeight).toBe(720);

    expect(cursor.next(0)).toEqual([]);
    expect(cursor.next(67).map((f) => f.timestampMs)).toEqual([33, 67]);
    expect(cursor.next(67)).toEqual([]);
  });

  it('respects the 250 ms seek-back threshold and re-stamps timestamps across loops', () => {
    const clip = parsePoseClip(makeClipJson(10, 30))!;
    // durationMs = 333, frameIntervalMs = Math.round(1000 / 30) = 33 => loopOffset = 366
    const cursor = createClipCursor(clip);

    expect(cursor.next(300).map((f) => f.timestampMs)).toEqual([
      0, 33, 67, 100, 133, 167, 200, 233, 267, 300,
    ]);

    // 50 is not < 300 - 250 (50), so treated as jitter without looping.
    expect(cursor.next(50)).toEqual([]);
    expect(cursor.next(300)).toEqual([]);

    // 49 < 300 - 250 triggers seek-back/loop re-stamp.
    expect(cursor.next(49).map((f) => f.timestampMs)).toEqual([366, 399]);
    expect(cursor.next(100).map((f) => f.timestampMs)).toEqual([433, 466]);
  });

  it('keeps timestamps strictly increasing across a loop when durationMs under-reports the last frame', () => {
    const json = { ...makeClipJson(10, 30), durationMs: 100 }; // last frame is at 300 ms
    const clip = parsePoseClip(json)!;
    const cursor = createClipCursor(clip);
    const first = cursor.next(300).map((f) => f.timestampMs);
    const looped = cursor.next(0).map((f) => f.timestampMs);
    expect(looped[0]).toBeGreaterThan(first[first.length - 1]!);
    expect(looped[0]).toBe(300 + 33); // stride = max(100, 300) + 33
  });

  it('caps a single step to the last MAX_FRAMES_PER_STEP (90) frames and supports reset()', () => {
    expect(MAX_FRAMES_PER_STEP).toBe(90);
    const clip = parsePoseClip(makeClipJson(120, 30))!;
    const cursor = createClipCursor(clip);

    const batch = cursor.next(10_000);
    expect(batch).toHaveLength(90);
    expect(batch[0]?.timestampMs).toBe(1000);
    expect(batch[89]?.timestampMs).toBe(3967);

    cursor.reset();
    expect(cursor.next(0).map((f) => f.timestampMs)).toEqual([0]);
  });
});

describe('recorded clip + MediaPipe PoseSourceProvider integration', () => {
  it('delivers all frames across a loop with face landmarks 1-10 redacted and zero drops', () => {
    const clip = parsePoseClip(makeClipJson(10, 30))!;
    const cursor = createClipCursor(clip);
    const provider = createMediapipePoseSource(makeFakeClock());
    const delivered: PoseFrame[] = [];
    const errors: string[] = [];

    provider.start(
      (frame) => delivered.push(frame),
      (err) => errors.push(err),
    );

    for (const t of [100, 200, 300, 33, 100]) {
      for (const raw of cursor.next(t)) {
        provider.ingest(raw);
      }
    }
    provider.stop();

    expect(errors).toEqual([]);
    expect(provider.stats()).toEqual({ delivered: 14, dropped: 0 });
    expect(delivered).toHaveLength(14);

    for (let i = 1; i < delivered.length; i += 1) {
      expect(delivered[i]!.timestampMs).toBeGreaterThan(delivered[i - 1]!.timestampMs);
    }
    for (const frame of delivered) {
      expect(frame.source).toBe('mediapipe');
      for (const idx of PRIVACY_REDACTED_LANDMARKS) {
        expect(frame.landmarks[idx]).toEqual({ x: 0, y: 0, z: 0, visibility: 0 });
      }
      expect(frame.landmarks[0]?.x).toBeCloseTo(0.1);
      expect(frame.landmarks[11]?.x).toBeCloseTo(0.21);
    }
  });
});

describe('selectPoseSource film mode', () => {
  it('requires consent first', () => {
    const res = selectPoseSource({
      simulate: false,
      film: true,
      consentGranted: false,
      liveAllowed: true,
      nativeAvailable: true,
      scenario: 'ball_mastery',
    });
    expect(res).toEqual({ ok: false, reason: 'consent_missing' });
  });

  it('returns mediapipe provider even when liveAllowed and nativeAvailable are false', () => {
    const res = selectPoseSource({
      simulate: false,
      film: true,
      consentGranted: true,
      liveAllowed: false,
      nativeAvailable: false,
      scenario: 'agility_shuttle',
    });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.provider.kind).toBe('mediapipe');
  });

  it('prefers film over simulate when both are true', () => {
    const res = selectPoseSource({
      simulate: true,
      film: true,
      consentGranted: true,
      liveAllowed: false,
      nativeAvailable: false,
      scenario: 'ball_mastery',
    });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.provider.kind).toBe('mediapipe');
  });

  it('falls through to simulate/live checks when film is false', () => {
    const res = selectPoseSource({
      simulate: false,
      film: false,
      consentGranted: true,
      liveAllowed: false,
      nativeAvailable: false,
      scenario: 'ball_mastery',
    });
    expect(res).toEqual({ ok: false, reason: 'parent_locked' });
  });
});
