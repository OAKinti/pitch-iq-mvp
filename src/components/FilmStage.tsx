import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { SkeletonOverlay } from './SkeletonOverlay';
import { createClipCursor, type PoseClip, type PoseSourceProvider } from '../services/cv';
import type { PoseFrame } from '../types/contracts';
import { borders, colors, radii, typography } from '../theme/tokens';

const MS_PER_SECOND = 1000;
/** ~30 Hz time updates; a requestAnimationFrame poll covers sparse events. */
const TIME_UPDATE_INTERVAL_S = 0.033;

export interface FilmStageProps {
  video: number;
  clip: PoseClip;
  /** Mediapipe-kind provider whose ingest() accepts RawPoseResult; null before the drill starts. */
  provider: PoseSourceProvider | null;
  running: boolean;
  frame: PoseFrame | null;
  testID?: string;
}

/**
 * Plays the recorded clip muted + looping and feeds its pose frames into the real pipeline.
 * The box uses the clip's aspect ratio so the (unmirrored) skeleton overlay lines up with the body.
 */
export function FilmStage({
  video,
  clip,
  provider,
  running,
  frame,
  testID = 'film-stage',
}: FilmStageProps): React.ReactElement {
  const player = useVideoPlayer(video, (p) => {
    p.loop = true;
    p.muted = true;
    p.timeUpdateEventInterval = TIME_UPDATE_INTERVAL_S;
  });
  const cursor = useMemo(() => createClipCursor(clip), [clip]);

  useEffect(() => {
    if (!running || !provider) {
      player.pause();
      cursor.reset();
      return undefined;
    }
    cursor.reset();
    player.currentTime = 0;
    player.play();

    const pump = (timeSeconds: number) => {
      for (const raw of cursor.next(timeSeconds * MS_PER_SECOND)) provider.ingest(raw);
    };
    const sub = player.addListener('timeUpdate', (e) => pump(e.currentTime));
    let raf = 0;
    const poll = () => {
      pump(player.currentTime);
      raf = requestAnimationFrame(poll);
    };
    raf = requestAnimationFrame(poll);

    return () => {
      sub.remove();
      cancelAnimationFrame(raf);
      player.pause();
      cursor.reset();
    };
  }, [running, provider, player, cursor]);

  return (
    <View
      testID={testID}
      style={[styles.stage, { aspectRatio: clip.imageWidth / clip.imageHeight }]}
    >
      <VideoView
        testID="film-video"
        player={player}
        contentFit="contain"
        nativeControls={false}
        style={StyleSheet.absoluteFill}
      />
      <SkeletonOverlay frame={frame} mirrored={false} fit="contain" />
      {!frame ? <Text style={styles.hint}>Film clip ready - start the drill</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    width: '100%',
    backgroundColor: colors.surface,
    borderWidth: borders.hairline,
    borderColor: colors.border,
    borderRadius: radii.sm,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hint: {
    color: colors.textMuted,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    letterSpacing: typography.letterSpacing.wide,
  },
});
