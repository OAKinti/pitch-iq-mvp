import { getFilmClip, loadLocalFilmClips, type FilmClipAsset } from '../../../services/cv/filmClips';
import { LANDMARK_COUNT } from '../../../types/contracts';

function poseJson() {
  return {
    version: 1,
    name: 'ball_mastery',
    fps: 30,
    durationMs: 100,
    imageWidth: 1024,
    imageHeight: 576,
    frames: [
      {
        timestampMs: 0,
        landmarks: Array.from({ length: LANDMARK_COUNT }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.9 })),
      },
    ],
  };
}

describe('loadLocalFilmClips', () => {
  it('returns an empty registry when the local file is missing (CI / fresh checkout)', () => {
    expect(
      loadLocalFilmClips(() => {
        throw new Error("Cannot find module './filmClips.local'");
      }),
    ).toEqual({});
  });

  it('returns an empty registry when the module has no LOCAL_FILM_CLIPS export', () => {
    expect(loadLocalFilmClips(() => ({}))).toEqual({});
    expect(loadLocalFilmClips(() => null)).toEqual({});
  });

  it('returns the wired clips so getFilmClip can validate them', () => {
    const asset: FilmClipAsset = { video: 7, pose: poseJson() };
    const registry = loadLocalFilmClips(() => ({ LOCAL_FILM_CLIPS: { ball_mastery: asset } }));
    const loaded = getFilmClip('ball_mastery', registry);
    expect(loaded?.video).toBe(7);
    expect(loaded?.clip.frames).toHaveLength(1);
    expect(getFilmClip('agility_shuttle', registry)).toBeNull();
  });
});
