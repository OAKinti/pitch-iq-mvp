import React, { useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, G, Line } from 'react-native-svg';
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

const GLOW_WIDTH_FACTOR = 4;
const GLOW_OPACITY = 0.22;
const JOINT_RING_FACTOR = 1.6;
const JOINT_RING_OPACITY = 0.3;

/** Web overlay: lime bones with a soft glow and cyan joints (react-native-svg; Skia breaks web export). */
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
  const smoothed = useMemo(() => (frame ? (smootherRef.current as FrameSmoother)(frame) : null), [frame]);
  const skeleton = useMemo(
    () => (smoothed ? projectSkeleton(smoothed, size, { mirrored, minVisibility, fit }) : null),
    [smoothed, size, mirrored, minVisibility, fit],
  );
  const r = sizes.jointDot / 2;
  return (
    <View testID={testID} style={StyleSheet.absoluteFill} pointerEvents="none" onLayout={onLayout}>
      {skeleton && size.width > 0 ? (
        <Svg testID={`${testID}-svg`} width={size.width} height={size.height}>
          <G>
            {skeleton.bones.map((b) => (
              <Line
                key={`g${b.from}-${b.to}`}
                x1={b.x1}
                y1={b.y1}
                x2={b.x2}
                y2={b.y2}
                stroke={colors.skeletonBone}
                strokeOpacity={GLOW_OPACITY}
                strokeWidth={borders.thick * GLOW_WIDTH_FACTOR}
                strokeLinecap="round"
              />
            ))}
            {skeleton.bones.map((b) => (
              <Line
                key={`b${b.from}-${b.to}`}
                x1={b.x1}
                y1={b.y1}
                x2={b.x2}
                y2={b.y2}
                stroke={colors.skeletonBone}
                strokeWidth={borders.thick}
                strokeLinecap="round"
              />
            ))}
            {skeleton.joints.map((j) => (
              <G key={`j${j.index}`}>
                <Circle
                  cx={j.x}
                  cy={j.y}
                  r={r * JOINT_RING_FACTOR}
                  fill={colors.skeletonJoint}
                  fillOpacity={JOINT_RING_OPACITY}
                />
                <Circle cx={j.x} cy={j.y} r={r} fill={colors.skeletonJoint} />
              </G>
            ))}
          </G>
        </Svg>
      ) : null}
    </View>
  );
}
