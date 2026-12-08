import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, G } from 'react-native-svg';
import type { ProgressSummary } from '../../domain/progress';
import { Avatar, HudButton, HudPanel, Pill, SectionLabel } from '../HudPrimitives';
import {

  careerTokens,
  colors,
  radii,
  sizes,
  spacing,
  typography,
} from '../../theme/tokens';
import { Flame, Pulse, useEased } from './motion';

const PERCENT = 100;
const QUARTER_TURN = -90;
const RING = careerTokens.sizes.ring;
const STROKE = careerTokens.sizes.ringStroke;
const RADIUS = (RING - STROKE) / 2;
const CIRC = 2 * Math.PI * RADIUS;

/** Daily goal ring: fills as XP is earned today, turns lime-solid with a check-style label when met. */
export function DailyGoalRing({ earned, goal, met }: { earned: number; goal: number; met: boolean }) {
  const reduced = useReducedMotion();
  const target = Math.min(1, earned / Math.max(1, goal));
  const frac = useEased(target, reduced);
  const centre = RING / 2;
  const tone = met ? colors.accent : colors.telemetry;
  return (
    <View
      testID="home-goal-ring"
      accessibilityRole="progressbar"
      accessibilityLabel={`Daily goal ${Math.min(earned, goal)} of ${goal} XP${met ? ', goal met' : ''}`}
      accessibilityValue={{ min: 0, max: goal, now: Math.min(earned, goal) }}
      style={styles.ringWrap}
    >
      <Svg width={RING} height={RING}>
        <Circle cx={centre} cy={centre} r={RADIUS} stroke={careerTokens.colors.trackIdle} strokeWidth={STROKE} fill="none" />
        {frac > 0 ? (
        <G rotation={QUARTER_TURN} origin={`${centre}, ${centre}`}>
            <Circle
              cx={centre}
              cy={centre}
              r={RADIUS}
              stroke={tone}
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeDasharray={`${CIRC * frac} ${CIRC}`}
              fill="none"
            />
          </G>
        ) : null}
      </Svg>
      <View style={styles.ringCentre} pointerEvents="none">
        <Text style={[styles.ringValue, met && styles.ringValueMet]}>{Math.min(earned, goal)}</Text>
        <Text style={styles.ringUnit}>{`/ ${goal} XP`}</Text>
      </View>
    </View>
  );
}

/** Animated XP bar toward the next level. */
export function XpBar({ into, size }: { into: number; size: number }) {
  const reduced = useReducedMotion();
  const frac = useEased(Math.min(1, into / Math.max(1, size)), reduced);
  return (
    <View
      testID="home-xp-bar"
      accessibilityRole="progressbar"
      accessibilityLabel={`${into} of ${size} XP to next level`}
      accessibilityValue={{ min: 0, max: size, now: into }}
      style={styles.xpTrack}
    >
      <View style={[styles.xpFill, { width: `${Math.round(frac * PERCENT)}%` }]} />
    </View>
  );
}

export function PlayerHeader({
  summary,
  positionLabel,
  coachLine,
  empty,
  nextLabel,
  onStart,
}: {
  summary: ProgressSummary;
  positionLabel: string;
  coachLine: string;
  empty: boolean;
  nextLabel: string;
  onStart: () => void;
}) {
  const { level, streakDays, today } = summary;
  const lit = streakDays > 0;
  return (
    <HudPanel accent glow testID="home-header" style={styles.panel}>
      <View style={styles.identity}>
        <Avatar name="You" tone="accent" size={sizes.avatarLg} testID="home-avatar" />
        <View style={styles.identityText}>
          <Text accessibilityRole="header" style={styles.name}>
            {positionLabel}
          </Text>
          <View style={styles.pillRow}>
            <Pill testID="home-level" label={`Lv ${level.level} · ${level.title}`} tone="accent" icon="shield" />
          </View>
        </View>
        <View testID="home-streak" style={styles.streak} accessibilityLabel={lit ? `${streakDays} day streak` : 'No streak yet'}>
          <Pulse active={lit} scale={careerTokens.motion.flameScale} durationMs={careerTokens.motion.flameMs}>
            <Flame size={careerTokens.sizes.flameLg} lit={lit} />
          </Pulse>
          {lit ? (
            <>
              <Text testID="home-streak-days" style={styles.streakNum}>
                {streakDays}
              </Text>
              <Text style={styles.streakUnit}>{streakDays === 1 ? 'day' : 'days'}</Text>
            </>
          ) : (
            <Text testID="home-streak-empty" style={styles.streakEmpty}>
              Start a streak today
            </Text>
          )}
        </View>
      </View>

      <View style={styles.xpBlock}>
        <View style={styles.xpHead}>
          <SectionLabel text="Level progress" />
          <Text testID="home-xp-text" style={styles.xpText}>{`${level.intoLevel} / ${level.levelSize} XP`}</Text>
        </View>
        <XpBar into={level.intoLevel} size={level.levelSize} />
        <Text style={styles.xpHint}>{`${level.levelSize - level.intoLevel} XP to level ${level.level + 1}`}</Text>
      </View>

      <View style={styles.goalRow}>
        <DailyGoalRing earned={today.earned} goal={today.goal} met={today.met} />
        <View style={styles.goalText}>
          <SectionLabel text="Daily goal" tone={today.met ? 'accent' : 'telemetry'} />
          <Text testID="home-goal-text" style={styles.goalMain}>
            {today.met ? 'Goal met' : `${today.earned} / ${today.goal} XP`}
          </Text>
          <Text style={styles.coach}>{coachLine}</Text>
        </View>
      </View>

      <HudButton
        testID="home-cta"
        icon="play"
        label={empty ? 'Start your first session' : `Next up: ${nextLabel}`}
        onPress={onStart}
      />
    </HudPanel>
  );
}

const styles = StyleSheet.create({
  panel: { gap: spacing.lg, padding: spacing.lg },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  identityText: { flexShrink: 1, gap: spacing.xs },
  pillRow: { flexDirection: 'row' },
  name: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.heading,
    fontWeight: typography.weight.black,
    letterSpacing: typography.letterSpacing.tight,
  },
  streak: { marginLeft: 'auto', alignItems: 'center', maxWidth: careerTokens.sizes.pathLabelW / 2 },
  streakNum: {
    color: careerTokens.colors.flame,
    fontFamily: typography.family.display,
    fontSize: typography.size.headline,
    fontWeight: typography.weight.black,
    ...typography.tabular,
  },
  streakUnit: {
    color: colors.textMuted,
    fontFamily: typography.family.mono,
    fontSize: typography.size.micro,
    letterSpacing: typography.letterSpacing.wide,
  },
  streakEmpty: {
    color: colors.textMuted,
    fontSize: typography.size.caption,
    textAlign: 'center',
  },
  xpBlock: { gap: spacing.sm },
  xpHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  xpText: {
    color: colors.textPrimary,
    fontFamily: typography.family.mono,
    fontSize: typography.size.body,
    fontWeight: typography.weight.medium,
    ...typography.tabular,
  },
  xpTrack: {
    height: careerTokens.sizes.xpBar,
    borderRadius: radii.pill,
    backgroundColor: careerTokens.colors.trackIdle,
    overflow: 'hidden',
  },
  xpFill: { height: '100%', borderRadius: radii.pill, backgroundColor: colors.accent },
  xpHint: { color: colors.textMuted, fontSize: typography.size.caption },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  goalText: { flexShrink: 1, gap: spacing.xs },
  goalMain: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.title,
    fontWeight: typography.weight.bold,
    ...typography.tabular,
  },
  coach: { color: colors.textSecondary, fontSize: typography.size.body, lineHeight: typography.size.body * typography.lineHeight.normal },
  ringWrap: { width: RING, height: RING, alignItems: 'center', justifyContent: 'center' },
  ringCentre: { position: 'absolute', alignItems: 'center' },
  ringValue: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.headline,
    fontWeight: typography.weight.black,
    ...typography.tabular,
  },
  ringValueMet: { color: colors.accent },
  ringUnit: {
    color: colors.textMuted,
    fontFamily: typography.family.mono,
    fontSize: typography.size.micro,
  },
});
