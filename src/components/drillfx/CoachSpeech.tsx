import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Reveal } from '../HudPrimitives';
import { borders, colors, drillfxTokens as fx, layout, radii, shadows, spacing, typography } from '../../theme/tokens';

/**
 * Original coach character: a friendly ball with eyes, a smile and a whistle on a lanyard. Drawn with
 * plain SVG shapes, no borrowed mascot art.
 */
export function CoachAvatar({ size = fx.coachAvatar, testID }: { size?: number; testID?: string }) {
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Your coach"
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}
    >
      <Svg width={fx.coachGlyph} height={fx.coachGlyph} viewBox="0 0 40 40">
        <Circle cx={20} cy={18} r={14} fill={fx.colors.ball} />
        <Path d="M20 7.5l5 3.6-1.9 5.8h-6.2L15 11.1z" fill={fx.colors.ballPatch} />
        <Circle cx={15} cy={19.5} r={1.8} fill={fx.colors.ballPatch} />
        <Circle cx={25} cy={19.5} r={1.8} fill={fx.colors.ballPatch} />
        <Path
          d="M15.5 24c1.2 1.6 2.8 2.4 4.5 2.4s3.3-.8 4.5-2.4"
          stroke={fx.colors.ballPatch}
          strokeWidth={1.6}
          strokeLinecap="round"
          fill="none"
        />
        <Path d="M12 30q8 6 16 0" stroke={fx.colors.flame} strokeWidth={1.4} fill="none" />
        <Rect x={17} y={31.5} width={7} height={4.5} rx={2.2} fill={fx.colors.flameCore} />
        <Circle cx={17.8} cy={34} r={1} fill={fx.colors.ballPatch} />
      </Svg>
    </View>
  );
}

/** Coach avatar plus a speech bubble. Pass `stepKey` so the bubble re-enters when the line changes. */
export function CoachSpeech({
  line,
  stepKey,
  testID = 'coach-speech',
}: {
  line: string;
  stepKey: string;
  testID?: string;
}) {
  return (
    <Reveal key={stepKey}>
      <View testID={testID} style={styles.row}>
        <CoachAvatar testID={`${testID}-avatar`} />
        <View style={styles.bubbleWrap}>
          <View style={styles.tail} />
          <View style={styles.bubble}>
            <Text testID={`${testID}-line`} style={styles.line}>
              {line}
            </Text>
          </View>
        </View>
      </View>
    </Reveal>
  );
}

/** Step progress bar for onboarding: one segment per step, filled up to the current one. */
export function StepProgress({
  step,
  total,
  testID = 'onboarding-progress',
}: {
  step: number;
  total: number;
  testID?: string;
}) {
  return (
    <View
      testID={testID}
      accessibilityRole="progressbar"
      accessibilityLabel={`Setup step ${step} of ${total}`}
      accessibilityValue={{ min: 1, max: total, now: step }}
      style={styles.steps}
    >
      {Array.from({ length: total }, (_, i) => (
        <View
          // eslint-disable-next-line react/no-array-index-key
          key={i}
          testID={`${testID}-seg-${i + 1}`}
          style={[styles.seg, i < step && styles.segOn, i === step - 1 && styles.segNow]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentDim,
    borderWidth: borders.thick,
    borderColor: colors.accentBorder,
    boxShadow: shadows.glowAccentSoft,
  },
  bubbleWrap: { flexShrink: 1, maxWidth: layout.contentNarrow, justifyContent: 'center' },
  bubble: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radii.lg,
    borderWidth: borders.hairline,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceRaised,
  },
  tail: {
    position: 'absolute',
    left: -fx.bubbleTail / 2,
    width: fx.bubbleTail,
    height: fx.bubbleTail,
    backgroundColor: colors.surfaceRaised,
    borderLeftWidth: borders.hairline,
    borderBottomWidth: borders.hairline,
    borderColor: colors.borderStrong,
    transform: [{ rotate: '45deg' }],
  },
  line: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.lead,
    fontWeight: typography.weight.bold,
    lineHeight: typography.size.lead * typography.lineHeight.normal,
  },
  steps: { flexDirection: 'row', gap: spacing.xs },
  seg: {
    flex: 1,
    height: fx.stepSegmentHeight,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceHigh,
  },
  segOn: { backgroundColor: colors.accentDim },
  segNow: { backgroundColor: colors.accent },
});
