import { isWebPoseAvailable, preloadWebPose } from './webPoseBinding.web';

/** Web: a browser that can open a camera (https/localhost) and run WebAssembly. */
export function isLiveCameraAvailable(): boolean {
  return isWebPoseAvailable();
}

/** Web: start downloading the model while the user reads the screen. */
export function preloadLiveVision(): void {
  preloadWebPose();
}
