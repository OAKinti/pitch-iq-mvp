import { LANDMARK_COUNT } from '../../types/contracts';
import { parsePoseClip, type PoseClip } from '../../services/cv/recordedClip';

/** In-test clip: `frameCount` frames at 30 fps (33 ms apart), landscape 640x480. */
export function makeClip(frameCount = 12): PoseClip {
  const landmarks = Array.from({ length: LANDMARK_COUNT }, (_, i) => ({
    x: 0.3 + (i % 5) * 0.1,
    y: 0.2 + (i % 7) * 0.1,
    z: 0,
    visibility: 1,
  }));
  const clip = parsePoseClip({
    version: 1,
    name: 'fixture',
    fps: 30,
    durationMs: frameCount * 33,
    imageWidth: 640,
    imageHeight: 480,
    frames: Array.from({ length: frameCount }, (_, i) => ({ timestampMs: i * 33, landmarks })),
  });
  if (!clip) throw new Error('fixture clip invalid');
  return clip;
}
