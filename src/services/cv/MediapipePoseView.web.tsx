import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing, typography } from '../../theme/tokens';
import type { MediapipePoseViewProps } from './MediapipePoseView';
import { startWebPoseSession, type VideoLike } from './webPoseBinding.web';

/**
 * Web live camera: a muted, inline <video> fed by getUserMedia, with pose landmarks pushed into the
 * provider. Frames never leave the browser. Cover-fit (centred) matches projectSkeleton's default fit via the frame's videoWidth/Height; the front camera is
 * mirrored with CSS (the overlay mirrors its x the same way).
 */
export function MediapipePoseView({
  provider,
  active,
  facing,
  style,
  onStatus,
}: MediapipePoseViewProps): React.ReactElement | null {
  const videoRef = useRef<VideoLike | null>(null);
  const [loading, setLoading] = useState(true);
  const onStatusRef = useRef(onStatus);
  onStatusRef.current = onStatus;

  useEffect(() => {
    const video = videoRef.current;
    if (!active || !video) return undefined;
    setLoading(true);
    const session = startWebPoseSession({
      video,
      facing,
      onResult: (raw) => provider.ingest(raw),
      onError: (error) => provider.reportNativeError(error),
      onStatus: (status) => {
        setLoading(status === 'loading');
        onStatusRef.current?.(status);
      },
    });
    return () => {
      session.stop();
      onStatusRef.current?.('ready');
    };
  }, [active, facing, provider]);

  if (!active) return null;
  return (
    <View style={[style, styles.fill]} pointerEvents="none">
      {React.createElement('video', {
        ref: (el: VideoLike | null) => {
          videoRef.current = el;
        },
        muted: true,
        playsInline: true,
        autoPlay: true,
        'data-testid': 'web-live-video',
        style: {
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: 'center center',
          transform: facing === 'front' ? 'scaleX(-1)' : 'none',
          backgroundColor: colors.surface,
        },
      })}
      {loading ? (
        <View style={styles.loading}>
          <Text testID="web-live-loading" style={styles.loadingText}>
            Loading coach vision…
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { overflow: 'hidden' },
  loading: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: colors.accent,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    letterSpacing: typography.letterSpacing.wide,
    padding: spacing.sm,
  },
});
