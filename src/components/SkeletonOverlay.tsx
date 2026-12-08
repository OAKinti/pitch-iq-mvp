import React, { useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Canvas, Circle, Group, Line, vec } from '@shopify/react-native-skia';
import {
  createFrameSmoother,
  projectSkeleton,
  type FitMode,
  type FrameSmoother,
} from '../domain/pose/skeleton';
import type { PoseFrame } from '../types/contracts';
import { borders, colors, sizes } from '../theme/tokens';

export interface SkeletonOverlayProps {
  frame: PoseFrame | null;
  mirrored: boolean;
  minVisibility?: number;
  /** Must match the video underneath: `cover` (live camera, default) or `contain` (letterboxed film). */
  fit?: FitMode;
  testID?: string;
}

export function SkeletonOverlay({
  frame,
  mirrored,
  minVisibility,
  fit = 'cover',
  testID = 'skeleton-overlay',
}: SkeletonOverlayProps): React.ReactElement {
  const smootherRef = useRef<FrameSmoother | null>(null);
  smootherRef.current ??= createFrameSmoother();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
  };
  // Smooth once per frame (not per resize), then project.
  const smoothed = useMemo(() => (frame ? (smootherRef.current as FrameSmoother)(frame) : null), [frame]);
  const skeleton = useMemo(
    () => (smoothed ? projectSkeleton(smoothed, size, { mirrored, minVisibility, fit }) : null),
    [smoothed, size, mirrored, minVisibility, fit],
  );

  return (
    <View testID={testID} style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={onLayout}>
      {skeleton ? (
        <Canvas style={StyleSheet.absoluteFill}>
          <Group>
            {skeleton.bones.map((b) => (
              <Line
                key={`b${b.from}-${b.to}`}
                p1={vec(b.x1, b.y1)}
                p2={vec(b.x2, b.y2)}
                color={colors.skeletonBone}
                style="stroke"
                strokeWidth={borders.thick}
              />
            ))}
            {skeleton.joints.map((j) => (
              <Circle key={`j${j.index}`} cx={j.x} cy={j.y} r={sizes.jointDot / 2} color={colors.skeletonJoint} />
            ))}
          </Group>
        </Canvas>
      ) : null}
    </View>
  );
}
