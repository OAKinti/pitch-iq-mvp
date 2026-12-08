import type React from 'react';

export interface GlassesCameraBackdropProps {
  /** Open the device camera. Only true after consent and a started drill. */
  active: boolean;
  /** Called with true when a camera feed is visible, false when it is not available. */
  onAvailability?: (live: boolean) => void;
}

/** Native: no camera backdrop (the animated pitch is used). Web has the getUserMedia version. */
export function GlassesCameraBackdrop(_props: GlassesCameraBackdropProps): React.ReactElement | null {
  return null;
}
