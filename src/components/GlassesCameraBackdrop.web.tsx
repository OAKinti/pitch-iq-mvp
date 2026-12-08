import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors } from '../theme/tokens';
import type { GlassesCameraBackdropProps } from './GlassesCameraBackdrop';

interface VideoEl {
  srcObject: unknown;
  play?: () => Promise<void> | void;
}

/**
 * Web: an inline, muted environment-facing camera feed behind the lens mask. The feed is only a
 * backdrop: it is never recorded, analysed or sent anywhere. Falls back silently when unavailable.
 */
export function GlassesCameraBackdrop({
  active,
  onAvailability,
}: GlassesCameraBackdropProps): React.ReactElement | null {
  const videoRef = useRef<VideoEl | null>(null);
  const cb = useRef(onAvailability);
  cb.current = onAvailability;

  useEffect(() => {
    if (!active) return undefined;
    const media = typeof navigator === 'undefined' ? undefined : navigator.mediaDevices;
    if (!media || typeof media.getUserMedia !== 'function') {
      cb.current?.(false);
      return undefined;
    }
    let cancelled = false;
    let stream: MediaStream | null = null;
    media
      .getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        const el = videoRef.current;
        if (el) {
          el.srcObject = s;
          void el.play?.();
          cb.current?.(true);
        }
      })
      .catch(() => {
        if (!cancelled) cb.current?.(false);
      });
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
      cb.current?.(false);
    };
  }, [active]);

  if (!active) return null;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {React.createElement('video', {
        ref: (el: VideoEl | null) => {
          videoRef.current = el;
        },
        muted: true,
        playsInline: true,
        autoPlay: true,
        'data-testid': 'glasses-camera-video',
        style: {
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          backgroundColor: colors.surface,
        },
      })}
    </View>
  );
}
