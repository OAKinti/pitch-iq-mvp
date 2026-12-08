const mockNative = jest.fn();
const mockWebAvail = jest.fn();
const mockWebPreload = jest.fn();
jest.mock('../../../services/cv/mediapipeBinding', () => ({
  isMediapipeAvailable: () => mockNative(),
}));
jest.mock('../../../services/cv/webPoseBinding.web', () => ({
  isWebPoseAvailable: () => mockWebAvail(),
  preloadWebPose: () => mockWebPreload(),
}));

import * as native from '../../../services/cv/liveAvailability';
import * as web from '../../../services/cv/liveAvailability.web';

describe('live camera availability by platform', () => {
  it('native: follows the pose module, preload is a no-op', () => {
    mockNative.mockReturnValue(true);
    expect(native.isLiveCameraAvailable()).toBe(true);
    mockNative.mockReturnValue(false);
    expect(native.isLiveCameraAvailable()).toBe(false);
    native.preloadLiveVision();
    expect(mockWebPreload).not.toHaveBeenCalled();
  });

  it('web: follows camera + WebAssembly support and preloads the model', () => {
    mockWebAvail.mockReturnValue(true);
    expect(web.isLiveCameraAvailable()).toBe(true);
    mockWebAvail.mockReturnValue(false);
    expect(web.isLiveCameraAvailable()).toBe(false);
    web.preloadLiveVision();
    expect(mockWebPreload).toHaveBeenCalledTimes(1);
  });
});
