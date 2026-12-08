import { isMediapipeAvailable } from './mediapipeBinding';

/** Native: live camera exists only in a Dev Client build that bundles the pose module. */
export function isLiveCameraAvailable(): boolean {
  return isMediapipeAvailable();
}

/** Native: nothing to warm up. */
export function preloadLiveVision(): void {
  // no-op
}
