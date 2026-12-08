import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { GlassesCameraBackdrop } from './GlassesCameraBackdrop';
import type { DrillType } from '../types/contracts';
import { borders, colors, motion, opacity, radii, sizes, spacing, typography } from '../theme/tokens';

/** Stage drawn in a 16:9 box; the lens mask uses an equal-aspect viewBox so it never distorts. */
const ASPECT = 16 / 9;
const VB_W = 160;
const VB_H = 90;
const COMPACT_WIDTH = 520;
const STRIPE_COUNT = 10;
const STRIPE_PERIOD_STRIPES = 2;
const TURF_LOOP_MS = 2600;
const BALL_DURATION_MS = 30_000;
const SHUTTLE_LEGS = 6;
const BALL_PACE_MAX = 180;
const SHUTTLE_PACE_MAX = 8;
const RING_STROKE = 5;
const MS_PER_SECOND = 1000;

/** Lens openings in viewBox units (two lenses with a nose gap, roughly the front silhouette). */
const LENS = { y: 20, h: 52, r: 15, left: { x: 8, w: 66 }, right: { x: 86, w: 66 } } as const;

function lensPath({ x, w }: { x: number; w: number }): string {
  const { y, h, r } = LENS;
  const b = r * 0.55; // bottom corners tighter than top: a shield-ish silhouette
  return [
    `M${x + r} ${y}`,
    `H${x + w - r}`,
    `A${r} ${r} 0 0 1 ${x + w} ${y + r}`,
    `V${y + h - b}`,
    `A${b} ${b} 0 0 1 ${x + w - b} ${y + h}`,
    `H${x + b}`,
    `A${b} ${b} 0 0 1 ${x} ${y + h - b}`,
    `V${y + r}`,
    `A${r} ${r} 0 0 1 ${x + r} ${y}`,
    'Z',
  ].join(' ');
}

const LEFT_LENS = lensPath(LENS.left);
const RIGHT_LENS = lensPath(LENS.right);
const MASK_PATH = `M0 0 H${VB_W} V${VB_H} H0 Z ${LEFT_LENS} ${RIGHT_LENS}`;

function formatClock(ms: number): string {
  const total = Math.max(0, ms) / MS_PER_SECOND;
  const m = Math.floor(total / 60);
  const s = (total % 60).toFixed(1).padStart(4, '0');
  return `${String(m).padStart(2, '0')}:${s}`;
}

export interface GlassesPovStageProps {
  drill: DrillType;
  running: boolean;
  /** Primary counter: touches or completed legs. */
  count: number;
  elapsedMs: number;
  /** Touches/min or m/s. */
  rate: number;
  cueText: string;
  /** 0 or 1: which side the next target is on. */
  targetSide: 0 | 1;
  /** Allow the web camera backdrop (consent granted and not parent-locked). */
  cameraAllowed: boolean;
  testID?: string;
}

function PitchBackdrop({ height }: { height: number }) {
  const reduced = useReducedMotion();
  const offset = useSharedValue(0);
  useEffect(() => {
    if (reduced) return undefined;
    offset.value = 0;
    offset.value = withRepeat(withTiming(1, { duration: TURF_LOOP_MS, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(offset);
  }, [offset, reduced]);
  const stripeH = height > 0 ? height / STRIPE_COUNT : 0;
  const period = stripeH * STRIPE_PERIOD_STRIPES;
  const moving = useAnimatedStyle(() => ({ transform: [{ translateY: offset.value * period }] }));
  return (
    <View style={styles.fill} pointerEvents="none">
      <Animated.View style={[styles.turf, { top: -period, height: height + period }, moving]}>
        {Array.from({ length: STRIPE_COUNT + STRIPE_PERIOD_STRIPES }, (_, i) => (
          <View
            key={i}
            style={[{ height: stripeH }, i % 2 === 0 ? styles.stripeA : styles.stripeB]}
          />
        ))}
        {[0.2, 0.55, 0.8].map((x, i) => (
          <View
            key={x}
            style={[styles.cone, { left: `${x * 100}%`, top: stripeH * (i * 2 + 1) }]}
          />
        ))}
      </Animated.View>
      <View style={styles.horizon} />
    </View>
  );
}

function TimerRing({ progress, label, size }: { progress: number; label: string; size: number }) {
  const r = (size - RING_STROKE) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, progress));
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.border} strokeWidth={RING_STROKE} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.telemetry}
          strokeWidth={RING_STROKE}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c * p} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={styles.ringLabelWrap}>
        <Text testID="glasses-timer" style={styles.ringLabel}>
          {label}
        </Text>
      </View>
    </View>
  );
}

function TargetMarker({ active, side }: { active: boolean; side: 'left' | 'right' }) {
  const reduced = useReducedMotion();
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (!active || reduced) {
      pulse.value = 1;
      return undefined;
    }
    pulse.value = withRepeat(
      withSequence(
        withTiming(1.25, { duration: motion.duration.slow }),
        withTiming(1, { duration: motion.duration.slow }),
      ),
      -1,
      false,
    );
    return () => cancelAnimation(pulse);
  }, [active, reduced, pulse]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  return (
    <Animated.View
      testID={`glasses-target-${side}`}
      style={[styles.marker, side === 'left' ? styles.markerLeft : styles.markerRight, active ? styles.markerOn : styles.markerOff, style]}
    >
      <View style={[styles.markerDot, active && styles.markerDotOn]} />
    </Animated.View>
  );
}

/**
 * Concept preview: a first-person view through a lens mask with a simulated AR HUD. Backdrop is the
 * device camera on web (when allowed) or an animated pitch. Driven by the simulated drill only.
 */
export function GlassesPovStage({
  drill,
  running,
  count,
  elapsedMs,
  rate,
  cueText,
  targetSide,
  cameraAllowed,
  testID = 'glasses-pov-stage',
}: GlassesPovStageProps): React.ReactElement {
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [cameraLive, setCameraLive] = useState(false);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setBox((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
  };
  const compact = box.width > 0 && box.width < COMPACT_WIDTH;
  const isBall = drill === 'ball_mastery';
  const progress = isBall ? elapsedMs / BALL_DURATION_MS : count / SHUTTLE_LEGS;
  const pace = Math.max(0, Math.min(1, rate / (isBall ? BALL_PACE_MAX : SHUTTLE_PACE_MAX)));
  const ringSize = compact ? sizes.avatar * 1.5 : sizes.avatar * 2.5;

  return (
    <View testID={testID} style={styles.stage} onLayout={onLayout}>
      {!cameraLive ? <PitchBackdrop height={box.height} /> : null}
      <GlassesCameraBackdrop active={running && cameraAllowed} onAvailability={setCameraLive} />

      {/* Lens mask: dark frame with two openings and a soft glowing edge. */}
      <Svg
        testID="glasses-lens-mask"
        style={StyleSheet.absoluteFill}
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        preserveAspectRatio="xMidYMid slice"
        pointerEvents="none"
      >
        <Path d={MASK_PATH} fill={colors.bg} fillOpacity={0.94} fillRule="evenodd" />
        {[LEFT_LENS, RIGHT_LENS].map((d, i) => (
          <React.Fragment key={i}>
            <Path d={d} fill="none" stroke={colors.accentGlow} strokeWidth={4} />
            <Path d={d} fill="none" stroke={colors.borderStrong} strokeWidth={0.8} />
          </React.Fragment>
        ))}
      </Svg>

      {/* HUD, positioned inside each lens. */}
      <View style={[styles.lens, styles.lensLeft, styles.lensLeftRow]} pointerEvents="none">
        <TimerRing progress={progress} label={formatClock(elapsedMs)} size={ringSize} />
        <View style={styles.counterWrap}>
          <Text
            testID="glasses-counter"
            style={[styles.counter, compact ? styles.counterCompact : styles.counterWide]}
          >
            {String(count)}
          </Text>
          <Text style={styles.counterLabel}>{isBall ? 'TOUCHES' : 'LEGS'}</Text>
        </View>
      </View>
      <View style={[styles.lens, styles.lensRight]} pointerEvents="none">
        <View style={styles.paceBlock}>
          <View style={styles.paceHeader}>
            <Text style={styles.counterLabel}>PACE</Text>
            <Text testID="glasses-pace" style={styles.paceValue}>
              {isBall ? String(Math.round(rate)) : rate.toFixed(1)}
              <Text style={styles.paceUnit}>{isBall ? ' /min' : ' m/s'}</Text>
            </Text>
          </View>
          <View style={styles.paceTrack}>
            <View style={[styles.paceFill, { width: `${pace * 100}%` }]} />
          </View>
        </View>
        <Text testID="glasses-caption" style={styles.caption} numberOfLines={2}>
          {cueText}
        </Text>
      </View>

      <TargetMarker side="left" active={running && targetSide === 0} />
      <TargetMarker side="right" active={running && targetSide === 1} />

      <View style={styles.tag} pointerEvents="none">
        <Text testID="glasses-concept-tag" style={styles.tagText}>
          Concept preview — simulated HUD
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    width: '100%',
    aspectRatio: ASPECT,
    backgroundColor: colors.bg,
    borderRadius: radii.lg,
    borderWidth: borders.hairline,
    borderColor: colors.borderStrong,
    overflow: 'hidden',
  },
  fill: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  turf: { position: 'absolute', left: 0, right: 0 },
  stripeA: { backgroundColor: colors.surface },
  stripeB: { backgroundColor: colors.surfaceRaised },
  horizon: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '22%',
    backgroundColor: colors.bg,
    opacity: opacity.muted,
  },
  cone: {
    position: 'absolute',
    width: spacing.lg,
    height: spacing.lg,
    borderRadius: radii.sm,
    backgroundColor: colors.warning,
  },
  lens: {
    position: 'absolute',
    top: '24%',
    height: '52%',
    width: '38%',
    padding: spacing.sm,
    justifyContent: 'space-between',
  },
  lensLeftRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  lensLeft: { left: '7%' },
  lensRight: { left: '55%' },
  ringLabelWrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  ringLabel: {
    color: colors.telemetry,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    fontWeight: typography.weight.bold,
    ...typography.tabular,
  },
  counterWrap: { alignItems: 'flex-end' },
  counter: {
    color: colors.accent,
    fontFamily: typography.family.display,
    fontWeight: typography.weight.black,
    textShadowColor: colors.accentGlow,
    textShadowRadius: spacing.md,
    ...typography.tabular,
  },
  counterCompact: { fontSize: typography.size.headline },
  counterWide: { fontSize: typography.size.display },
  counterLabel: {
    color: colors.textMuted,
    fontFamily: typography.family.mono,
    fontSize: typography.size.micro,
    letterSpacing: typography.letterSpacing.hud,
  },
  paceBlock: { gap: spacing.xs },
  paceHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  paceValue: {
    color: colors.telemetry,
    fontFamily: typography.family.mono,
    fontSize: typography.size.bodyLg,
    fontWeight: typography.weight.bold,
    ...typography.tabular,
  },
  paceUnit: { color: colors.textMuted, fontSize: typography.size.micro },
  paceTrack: {
    height: sizes.statBarHeight,
    borderRadius: radii.pill,
    backgroundColor: colors.telemetryDim,
    overflow: 'hidden',
  },
  paceFill: { height: '100%', backgroundColor: colors.telemetry },
  caption: {
    color: colors.textPrimary,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    letterSpacing: typography.letterSpacing.wide,
    textAlign: 'right',
  },
  marker: {
    position: 'absolute',
    bottom: '24%',
    width: sizes.avatar,
    height: sizes.avatar,
    borderRadius: radii.pill,
    borderWidth: borders.thick,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markerLeft: { left: '22%' },
  markerRight: { right: '22%' },
  markerOn: { borderColor: colors.telemetry, backgroundColor: colors.telemetryGlow },
  markerOff: { borderColor: colors.border, opacity: opacity.muted },
  markerDot: { width: spacing.sm, height: spacing.sm, borderRadius: radii.pill, backgroundColor: colors.textMuted },
  markerDotOn: { backgroundColor: colors.telemetry },
  tag: {
    position: 'absolute',
    top: spacing.sm,
    alignSelf: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.scrim,
    borderWidth: borders.hairline,
    borderColor: colors.borderStrong,
  },
  tagText: {
    color: colors.textSecondary,
    fontFamily: typography.family.mono,
    fontSize: typography.size.micro,
    letterSpacing: typography.letterSpacing.wide,
  },
});
