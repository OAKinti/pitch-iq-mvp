import type { DrillType } from '../../types/contracts';
import { parsePoseClip, type PoseClip } from './recordedClip';

/** One recorded demo clip: the original video plus its offline-extracted pose JSON. */
export interface FilmClipAsset {
  /** `require('../../../demo/clips/<name>.mp4')` (Metro asset module id). */
  video: number;
  /** `require('../../../demo/clips/<name>.pose.json')` (validated by parsePoseClip at load). */
  pose: unknown;
}

/**
 * Film Mode registry. Wiring a clip is one line per drill (see demo/clips/README.md), e.g.
 *   ball_mastery: {
 *     video: require('../../../demo/clips/ball_mastery.mp4'),
 *     pose: require('../../../demo/clips/ball_mastery.pose.json'),
 *   },
 */
export const FILM_CLIPS: Partial<Record<DrillType, FilmClipAsset>> = {};

export interface LoadedFilmClip {
  video: number;
  clip: PoseClip;
}

/** Returns the validated clip for a drill, or null when none is wired or its JSON is invalid. */
export function getFilmClip(
  drill: DrillType,
  registry: Partial<Record<DrillType, FilmClipAsset>> = FILM_CLIPS,
): LoadedFilmClip | null {
  const asset = registry[drill];
  if (!asset) return null;
  const clip = parsePoseClip(asset.pose);
  return clip ? { video: asset.video, clip } : null;
}
