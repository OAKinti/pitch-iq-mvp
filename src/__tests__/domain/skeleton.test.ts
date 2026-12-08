import {
  SKELETON_BONES,
  computeFit,
  createFrameSmoother,
  projectSkeleton,
} from '../../domain/pose/skeleton';
import type { Landmark, PoseFrame } from '../../types/contracts';

function frame(over: Partial<PoseFrame> = {}, fill: Partial<Landmark> = {}): PoseFrame {
  return {
    timestampMs: 0,
    frameIndex: 0,
    landmarks: Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 1, ...fill })),
    imageWidth: 100,
    imageHeight: 200,
    source: 'mock',
    ...over,
  };
}

describe('SKELETON_BONES', () => {
  it('only references joints 11-32', () => {
    for (const [a, b] of SKELETON_BONES) {
      expect(a).toBeGreaterThanOrEqual(11);
      expect(b).toBeLessThanOrEqual(32);
    }
  });
});

describe('projectSkeleton', () => {
  it('never projects indices 0-10 even from an unsanitized frame', () => {
    const out = projectSkeleton(frame(), { width: 100, height: 200 });
    expect(out.joints).toHaveLength(22);
    expect(out.joints.every((j) => j.index >= 11)).toBe(true);
    expect(out.bones.every((b) => b.from >= 11 && b.to >= 11)).toBe(true);
    expect(out.bones).toHaveLength(SKELETON_BONES.length);
  });

  it('cover-fits a portrait image into a wider view (crops vertically)', () => {
    const f = frame();
    const lm = [...f.landmarks];
    lm[11] = { x: 0, y: 0, z: 0, visibility: 1 };
    lm[12] = { x: 1, y: 1, z: 0, visibility: 1 };
    // image 100x200, view 200x200 -> s=2, ox=0, oy=(200-400)/2=-100
    const out = projectSkeleton({ ...f, landmarks: lm }, { width: 200, height: 200 });
    expect(out.joints.find((j) => j.index === 11)).toMatchObject({ x: 0, y: -100 });
    expect(out.joints.find((j) => j.index === 12)).toMatchObject({ x: 200, y: 300 });
  });

  it('cover-fits a landscape image into a taller view (crops horizontally)', () => {
    const f = frame({ imageWidth: 200, imageHeight: 100 });
    const lm = [...f.landmarks];
    lm[11] = { x: 0, y: 0, z: 0, visibility: 1 };
    lm[12] = { x: 1, y: 1, z: 0, visibility: 1 };
    // view 100x100 -> s=1, ox=(100-200)/2=-50, oy=0
    const out = projectSkeleton({ ...f, landmarks: lm }, { width: 100, height: 100 });
    expect(out.joints.find((j) => j.index === 11)).toMatchObject({ x: -50, y: 0 });
    expect(out.joints.find((j) => j.index === 12)).toMatchObject({ x: 150, y: 100 });
  });

  it('mirrors x', () => {
    const f = frame();
    const lm = [...f.landmarks];
    lm[11] = { x: 0.25, y: 0.5, z: 0, visibility: 1 };
    const view = { width: 100, height: 200 };
    const plain = projectSkeleton({ ...f, landmarks: lm }, view).joints.find((j) => j.index === 11);
    const mir = projectSkeleton({ ...f, landmarks: lm }, view, { mirrored: true }).joints.find(
      (j) => j.index === 11,
    );
    expect(plain?.x).toBeCloseTo(25);
    expect(mir?.x).toBeCloseTo(75);
    expect(mir?.y).toBeCloseTo(plain?.y ?? NaN);
  });

  it('filters by visibility and drops bones with a hidden end', () => {
    const f = frame();
    const lm = [...f.landmarks];
    lm[13] = { x: 0.5, y: 0.5, z: 0, visibility: 0.2 };
    const out = projectSkeleton({ ...f, landmarks: lm }, { width: 100, height: 200 });
    expect(out.joints.some((j) => j.index === 13)).toBe(false);
    expect(out.bones.some((b) => b.from === 13 || b.to === 13)).toBe(false);
    const lenient = projectSkeleton(
      { ...f, landmarks: lm },
      { width: 100, height: 200 },
      { minVisibility: 0.1 },
    );
    expect(lenient.joints.some((j) => j.index === 13)).toBe(true);
  });

  it('fails closed on NaN visibility (unsanitized frame)', () => {
    const f = frame();
    const lm = [...f.landmarks];
    lm[14] = { x: 0.5, y: 0.5, z: 0, visibility: Number.NaN };
    const out = projectSkeleton({ ...f, landmarks: lm }, { width: 100, height: 200 });
    expect(out.joints.some((j) => j.index === 14)).toBe(false);
    expect(out.bones.some((b) => b.from === 14 || b.to === 14)).toBe(false);
  });

  it('returns an empty skeleton for a zero view or image', () => {
    expect(projectSkeleton(frame(), { width: 0, height: 100 })).toEqual({ joints: [], bones: [] });
    expect(projectSkeleton(frame(), { width: 100, height: -1 })).toEqual({ joints: [], bones: [] });
    expect(
      projectSkeleton(frame({ imageWidth: 0 }), { width: 100, height: 100 }).joints,
    ).toHaveLength(0);
    expect(
      projectSkeleton(frame({ imageHeight: 0 }), { width: 100, height: 100 }).joints,
    ).toHaveLength(0);
  });
});

function at(lmX: number, lmY: number, over: Partial<PoseFrame>): PoseFrame {
  const f = frame(over);
  const lm = [...f.landmarks];
  lm[11] = { x: lmX, y: lmY, z: 0, visibility: 1 };
  return { ...f, landmarks: lm };
}
const j11 = (f: PoseFrame, view: { width: number; height: number }, o = {}) =>
  projectSkeleton(f, view, o).joints.find((j) => j.index === 11);

describe('computeFit / cover transform', () => {
  it('16:9 video in a 4:3 box: crops the sides', () => {
    const t = computeFit({ width: 1280, height: 720 }, { width: 400, height: 300 }, 'cover');
    expect(t?.scale).toBeCloseTo(300 / 720);
    expect(t?.offsetY).toBeCloseTo(0);
    expect(t?.offsetX).toBeCloseTo((400 - 1280 * (300 / 720)) / 2); // about -66.7
    const f = at(0.5, 0.5, { imageWidth: 1280, imageHeight: 720 });
    const p = j11(f, { width: 400, height: 300 });
    expect(p?.x).toBeCloseTo(200);
    expect(p?.y).toBeCloseTo(150);
    // left edge of the video lies outside the box
    expect(j11(at(0, 0, { imageWidth: 1280, imageHeight: 720 }), { width: 400, height: 300 })?.x).toBeLessThan(0);
  });

  it('4:3 video in a 9:16 box: crops the sides heavily', () => {
    const t = computeFit({ width: 640, height: 480 }, { width: 360, height: 640 }, 'cover');
    expect(t?.scale).toBeCloseTo(640 / 480);
    expect(t?.offsetX).toBeCloseTo((360 - 640 * (640 / 480)) / 2);
    const p = j11(at(0.75, 0.25, { imageWidth: 640, imageHeight: 480 }), { width: 360, height: 640 });
    expect(p?.x).toBeCloseTo(0.75 * 640 * (640 / 480) + (360 - 640 * (640 / 480)) / 2);
    expect(p?.y).toBeCloseTo(0.25 * 640);
  });

  it('mirrored front camera flips about the box centre under cover crop', () => {
    const view = { width: 360, height: 640 };
    const f = at(0.3, 0.5, { imageWidth: 640, imageHeight: 480 });
    const plain = j11(f, view)?.x ?? NaN;
    const mir = j11(f, view, { mirrored: true })?.x ?? NaN;
    expect(plain + mir).toBeCloseTo(view.width); // symmetric around the centre
  });

  it('contain letterboxes instead of cropping', () => {
    const t = computeFit({ width: 640, height: 480 }, { width: 800, height: 800 }, 'contain');
    expect(t?.scale).toBeCloseTo(1.25);
    expect(t?.offsetX).toBeCloseTo(0);
    expect(t?.offsetY).toBeCloseTo(100);
    const p = j11(at(0, 0, { imageWidth: 640, imageHeight: 480 }), { width: 800, height: 800 }, { fit: 'contain' });
    expect(p).toMatchObject({ x: 0, y: 100 });
  });

  it('defaults to cover and rejects degenerate sizes', () => {
    expect(computeFit({ width: 10, height: 10 }, { width: 20, height: 10 })?.scale).toBe(2);
    expect(computeFit({ width: 0, height: 10 }, { width: 20, height: 10 })).toBeNull();
    expect(computeFit({ width: 10, height: 10 }, { width: 0, height: 10 })).toBeNull();
  });
});

describe('createFrameSmoother (One-Euro)', () => {
  const moving = (x: number, ts: number) => at(x, 0.5, { timestampMs: ts });

  it('passes the first frame through and keeps shape/visibility', () => {
    const s = createFrameSmoother();
    const f = moving(0.4, 0);
    expect(s(f)).toBe(f);
    const out = s(moving(0.5, 50));
    expect(out.landmarks).toHaveLength(33);
    expect(out.landmarks[11]?.visibility).toBe(1);
    expect(out.imageWidth).toBe(f.imageWidth);
  });

  it('damps jitter on a still joint', () => {
    const s = createFrameSmoother();
    s(moving(0.5, 0));
    const out = s(moving(0.51, 50));
    expect(out.landmarks[11]?.x).toBeGreaterThan(0.5);
    expect(out.landmarks[11]?.x).toBeLessThan(0.51);
  });

  it('tracks fast motion with under one frame of lag', () => {
    const s = createFrameSmoother();
    let x = 0.2;
    let out = s(moving(x, 0));
    // 3 units/s sweep at 20 fps, long enough for the speed estimate to converge
    for (let i = 1; i <= 12; i++) {
      x += 0.15;
      out = s(moving(x, i * 50));
    }
    const lag = x - (out.landmarks[11]?.x ?? 0);
    expect(lag).toBeLessThan(0.15); // less than one frame of travel
  });

  it('is idempotent for the same frame object (React double render must not reset the filter)', () => {
    const s = createFrameSmoother();
    s(moving(0.5, 0));
    const f = moving(0.51, 50);
    const first = s(f);
    expect(s(f)).toBe(first); // repeat returns the cached output, not a reset passthrough
    expect(first).not.toBe(f);
    const next = s(moving(0.52, 100));
    expect(next.landmarks[11]?.x).toBeLessThan(0.52); // still smoothing, state not reset
  });

  it('restarts on a long gap or a backwards clock', () => {
    const s = createFrameSmoother();
    s(moving(0.1, 0));
    s(moving(0.2, 50));
    const gap = moving(0.9, 2000);
    expect(s(gap)).toBe(gap);
    const back = moving(0.3, 100);
    expect(s(back)).toBe(back);
  });
});
