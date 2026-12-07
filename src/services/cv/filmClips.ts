import type { DrillType } from '../../types/contracts';
import { parsePoseClip, type PoseClip } from './recordedClip';

/** One recorded demo clip: the original video plus its offline-extracted pose JSON. */
export interface FilmClipAsset {
  /** `require('../../../demo/clips/<name>.mp4')` (Metro asset module id). */
  video: number;
  /** `require('../../../demo/clips/<name>.pose.json')` (validated by parsePoseClip at load). */
  pose: unknown;
}

type FilmClipRegistry = Partial<Record<DrillType, FilmClipAsset>>;

/**
 * Loads the optional, git-ignored `filmClips.local.ts` (see demo/clips/README.md), so the owner's
 * footage stays on the demo laptop and never enters git or CI. Metro treats a `require` inside
 * `try` as an optional dependency; without the file Film Mode shows "Film clip not added yet".
 */
export function loadLocalFilmClips(load: () => unknown): FilmClipRegistry {
  try {
    const mod = load() as { LOCAL_FILM_CLIPS?: FilmClipRegistry } | null;
    return mod?.LOCAL_FILM_CLIPS ?? {};
  } catch {
    return {};
  }
}

// The require must sit directly in a module-scope `try` block (not inside a closure) for Metro to
// detect it as an optional dependency and bundle cleanly when the file is absent.
let localModule: unknown = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  localModule = require('./filmClips.local');
} catch {
  localModule = null;
}

export const FILM_CLIPS: FilmClipRegistry = loadLocalFilmClips(() => localModule);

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
