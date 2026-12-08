import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { HudButton, HudPanel, SectionLabel } from './HudPrimitives';
import { SkeletonOverlay } from './SkeletonOverlay';
import { generateFrames } from '../domain/mock/mockPoseGenerator';
import { TARGET_FPS, type DrillType, type PoseFrame } from '../types/contracts';
import { borders, colors, motion, radii, sizes, spacing, typography } from '../theme/tokens';

const MS_PER_SECOND = 1000;
const FRAME_MS = MS_PER_SECOND / TARGET_FPS;
const WIDE_BREAKPOINT = 900;
const DEMO_FRAMES = 60;
const STATIC_FRAME_INDEX = 6;
const CONE_COUNT = 2;
const PORTRAIT_ASPECT = 9 / 16;
const LANDSCAPE_ASPECT = 16 / 9;
const POP_SCALE = 1.25;

export interface DrillGuide {
  readonly title: string;
  readonly tagline: string;
  readonly caption: string;
  readonly steps: readonly { readonly heading: string; readonly body: string }[];
}

export const DRILL_GUIDES: Readonly<Record<DrillType, DrillGuide>> = {
  ball_mastery: {
    title: 'Ball Mastery',
    tagline: 'Quick toe taps, both feet, 30 seconds.',
    caption: 'Toe taps, left and right',
    steps: [
      {
        heading: 'Set up',
        body: 'Prop the phone at hip height, 2-3 m away. Keep your whole body in frame, head to feet.',
      },
      {
        heading: 'The move',
        body: 'Tap the top of the ball with alternating toes, light and fast. Stay on the spot and keep your chest up.',
      },
      {
        heading: 'What is scored',
        body: 'Every clean touch counts. Your touch count and steady rhythm feed your OVR.',
      },
    ],
  },
  agility_shuttle: {
    title: 'Agility Shuttle',
    tagline: 'Sprint, plant and cut. Six legs, no wasted steps.',
    caption: '5-10-5 cuts between the cones',
    steps: [
      {
        heading: 'Set up',
        body: 'Prop the phone at hip height, 2-3 m back, so both cones and your full body stay in frame.',
      },
      {
        heading: 'The move',
        body: 'Sprint to one cone, plant, cut hard and sprint back. Stay low on every turn. That is the 5-10-5 pattern.',
      },
      {
        heading: 'What is scored',
        body: 'Split times, peak speed and how fast you get out of each turn. Sharper cuts raise your OVR.',
      },
    ],
  },
};

/** Loops pre-generated mock frames at ~30 fps. Honors reduced motion by holding one frame. */
function useDemoFrame(drill: DrillType): PoseFrame {
  const reduced = useReducedMotion();
  const frames = useMemo(
    () =>
      drill === 'ball_mastery'
        ? generateFrames({ scenario: 'ball_mastery', seed: 3, noise: 0, startDelayMs: 0 }, DEMO_FRAMES)
        : generateFrames(
            { scenario: 'agility_shuttle', seed: 3, noise: 0, startDelayMs: 0, legs: 2, legDurationMs: 1000 },
            DEMO_FRAMES,
          ),
    [drill],
  );
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (reduced) return undefined;
    const id = setInterval(() => setTick((t) => t + 1), FRAME_MS);
    return () => clearInterval(id);
  }, [reduced]);
  const base = frames[(reduced ? STATIC_FRAME_INDEX : tick) % frames.length] as PoseFrame;
  return useMemo(() => ({ ...base, timestampMs: tick * FRAME_MS, frameIndex: tick }), [base, tick]);
}

export function DrillDemo({ drill, testID = 'drill-demo' }: { drill: DrillType; testID?: string }) {
  const frame = useDemoFrame(drill);
  const isBall = drill === 'ball_mastery';
  return (
    <View style={styles.demoWrap}>
      <View
        testID={testID}
        style={[
          styles.demoStage,
          isBall ? styles.demoStagePortrait : styles.demoStageLandscape,
        ]}
      >
        <View style={styles.pitchLine} />
        {!isBall
          ? Array.from({ length: CONE_COUNT }, (_, i) => (
              <View key={i} style={[styles.cone, i === 0 ? styles.coneLeft : styles.coneRight]} />
            ))
          : null}
        <SkeletonOverlay frame={frame} mirrored={false} testID="demo-skeleton" />
      </View>
      <SectionLabel text={DRILL_GUIDES[drill].caption} tone="telemetry" />
    </View>
  );
}

export interface DrillWalkthroughProps {
  drill: DrillType;
  onReady: () => void;
  onSkip: () => void;
  /** Ready is blocked (for example, no consent yet). */
  readyDisabled?: boolean;
  testID?: string;
}

/** "How it works" card: animated demo of the move, three short steps, a Ready button. */
export function DrillWalkthrough({
  drill,
  onReady,
  onSkip,
  readyDisabled = false,
  testID = 'drill-walkthrough',
}: DrillWalkthroughProps) {
  const { width } = useWindowDimensions();
  const wide = width >= WIDE_BREAKPOINT;
  const guide = DRILL_GUIDES[drill];
  return (
    <HudPanel testID={testID} title="How it works" accent>
      <View style={[styles.body, wide && styles.bodyWide]}>
        <View style={styles.demoCol}>
          <DrillDemo drill={drill} />
        </View>
        <View style={styles.stepsCol}>
          <Text style={styles.guideTitle}>{guide.title}</Text>
          <Text style={styles.guideTagline}>{guide.tagline}</Text>
          {guide.steps.map((s, i) => (
            <View key={s.heading} style={styles.step}>
              <View style={styles.stepBadge}>
                <Text style={styles.stepBadgeText}>{i + 1}</Text>
              </View>
              <View style={styles.stepText}>
                <Text style={styles.stepHeading}>{s.heading}</Text>
                <Text style={styles.stepBody}>{s.body}</Text>
              </View>
            </View>
          ))}
          <View style={styles.actions}>
            <View style={styles.actionMain}>
              <HudButton
                testID="walkthrough-ready"
                label="Ready"
                onPress={onReady}
                disabled={readyDisabled}
              />
            </View>
            <HudButton testID="walkthrough-skip" label="Skip" variant="ghost" onPress={onSkip} />
          </View>
        </View>
      </View>
    </HudPanel>
  );
}

/** Big 3-2-1 overlay. Fill the parent; pointer events pass through to nothing. */
export function DrillCountdown({ value, testID = 'drill-countdown' }: { value: number; testID?: string }) {
  const reduced = useReducedMotion();
  const pop = useSharedValue(1);
  useEffect(() => {
    if (reduced) return;
    pop.value = POP_SCALE;
    pop.value = withSequence(
      withTiming(POP_SCALE, { duration: 0 }),
      withTiming(1, { duration: motion.duration.slow }),
    );
  }, [value, pop, reduced]);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  return (
    <View testID={testID} style={styles.countdown} pointerEvents="none">
      <Animated.Text testID="countdown-value" style={[styles.countdownText, animated]}>
        {String(value)}
      </Animated.Text>
      <SectionLabel text="Get in position" tone="accent" />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  bodyWide: { flexDirection: 'row', alignItems: 'flex-start' },
  demoCol: { alignItems: 'center' },
  stepsCol: { flex: 1, gap: spacing.md },
  demoWrap: { alignItems: 'center', gap: spacing.sm, width: '100%' },
  demoStage: {
    backgroundColor: colors.surface,
    borderWidth: borders.hairline,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    overflow: 'hidden',
    width: '100%',
  },
  demoStagePortrait: { aspectRatio: PORTRAIT_ASPECT, maxWidth: sizes.ovrCardWidth / 2 },
  demoStageLandscape: { aspectRatio: LANDSCAPE_ASPECT, maxWidth: sizes.ovrCardWidth },
  pitchLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: spacing.xl,
    height: borders.hairline,
    backgroundColor: colors.gridLine,
  },
  cone: {
    position: 'absolute',
    bottom: spacing.xl,
    width: spacing.lg,
    height: spacing.lg,
    borderRadius: radii.sm,
    backgroundColor: colors.warning,
  },
  coneLeft: { left: spacing.md },
  coneRight: { right: spacing.md },
  guideTitle: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.title,
    fontWeight: typography.weight.black,
  },
  guideTagline: { color: colors.textSecondary, fontSize: typography.size.body },
  step: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  stepBadge: {
    width: sizes.avatar - spacing.sm,
    height: sizes.avatar - spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.accentDim,
    borderWidth: borders.hairline,
    borderColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: {
    color: colors.accent,
    fontFamily: typography.family.mono,
    fontWeight: typography.weight.bold,
    fontSize: typography.size.body,
  },
  stepText: { flex: 1, gap: spacing.xxs },
  stepHeading: {
    color: colors.textPrimary,
    fontSize: typography.size.bodyLg,
    fontWeight: typography.weight.bold,
  },
  stepBody: {
    color: colors.textSecondary,
    fontSize: typography.size.body,
    lineHeight: typography.size.body * typography.lineHeight.normal,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  actionMain: { flex: 1 },
  countdown: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.scrim,
  },
  countdownText: {
    color: colors.accent,
    fontFamily: typography.family.display,
    fontSize: typography.size.hero * 2,
    fontWeight: typography.weight.black,
    textShadowColor: colors.accentGlow,
    textShadowRadius: spacing.xl,
    ...typography.tabular,
  },
});
