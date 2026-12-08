import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { HudButton, HudPanel, SectionLabel } from '../HudPrimitives';
import { Icon } from '../Icon';
import { Confetti } from './Confetti';
import { coachLine } from './feedCopy';
import { levelFromXp, summarizeProgress, xpForResult } from '../../domain/progress';
import type { DrillResult } from '../../types/contracts';
import {
  borders,
  colors,
  feedTokens,
  radii,
  sizes,
  spacing,
  typography,
} from '../../theme/tokens';

const PERCENT = 100;
const CUBIC = 3;
const FRAME_MS = 16;
const QUARTER_TURN = -90;

/** Eased 0 -> target over `ms`. Reduced motion jumps to the target. */
function useEased(target: number, reduced: boolean, ms: number): number {
  const [value, setValue] = useState(reduced ? target : 0);
  useEffect(() => {
    if (reduced) {
      setValue(target);
      return undefined;
    }
    const start = Date.now();
    const id = setInterval(() => {
      const t = Math.min(1, (Date.now() - start) / ms);
      setValue(target * (1 - Math.pow(1 - t, CUBIC)));
      if (t >= 1) clearInterval(id);
    }, FRAME_MS);
    return () => clearInterval(id);
  }, [target, reduced, ms]);
  return value;
}

/** A flame drawn inline (no icon in the shared set). */
function Flame({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12 2c1 3.5 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.2 1.5.9 2.4 1.8 2.8C10.2 8.5 10.6 5 12 2z"
        fill={color}
      />
    </Svg>
  );
}

function GoalRing({ progress, met }: { progress: number; met: boolean }) {
  const size = feedTokens.goalRing;
  const stroke = feedTokens.goalRingStroke;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const centre = size / 2;
  const tone = met ? colors.accent : colors.telemetry;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle cx={centre} cy={centre} r={r} stroke={colors.border} strokeWidth={stroke} fill="none" />
        <G rotation={QUARTER_TURN} origin={`${centre}, ${centre}`}>
          <Circle
            cx={centre}
            cy={centre}
            r={r}
            stroke={tone}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${c * Math.min(1, progress)} ${c}`}
            fill="none"
          />
        </G>
      </Svg>
      <View style={styles.ringCentre} pointerEvents="none">
        {met ? <Icon name="check" size={feedTokens.flameSize - spacing.sm} color={tone} /> : null}
      </View>
    </View>
  );
}

export interface PostDrillCelebrationProps {
  /** The newest result, the one just finished. */
  readonly latest: DrillResult;
  /** Every saved result including `latest`. */
  readonly results: readonly DrillResult[];
  readonly now: Date;
  readonly onContinue: () => void;
}

/**
 * Streak-app style moment after a drill: XP count-up, level bar, streak flame, daily goal ring,
 * one warm coach line and a confetti burst. Everything reads from the shared progress domain.
 */
export function PostDrillCelebration({ latest, results, now, onContinue }: PostDrillCelebrationProps) {
  const reduced = useReducedMotion();
  const xp = xpForResult(latest);
  const summary = summarizeProgress(results, now);
  const before = levelFromXp(Math.max(0, summary.totalXp - xp.total));
  const after = summary.level;
  const leveledUp = after.level > before.level;
  // Level-up: the bar fills a fresh level from empty; otherwise it grows from where it was.
  const fromFrac = leveledUp ? 0 : before.progress;
  const toFrac = after.progress;

  const xpShown = useEased(xp.total, reduced, feedTokens.countMs);
  const barT = useEased(1, reduced, feedTokens.countMs);
  const barFrac = fromFrac + (toFrac - fromFrac) * barT;
  const done = xpShown >= xp.total;

  const pulse = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (reduced) return undefined;
    const run = Animated.sequence([
      Animated.delay(feedTokens.countMs),
      Animated.timing(pulse, { toValue: feedTokens.pulseScale, duration: feedTokens.pulseMs, useNativeDriver: false }),
      Animated.timing(pulse, { toValue: 1, duration: feedTokens.pulseMs, useNativeDriver: false }),
    ]);
    run.start();
    return () => run.stop();
  }, [reduced, pulse]);

  const streak = summary.streakDays;
  const goal = summary.today;

  return (
    <HudPanel testID="celebrate" accent glow style={styles.panel}>
      <Confetti />
      <SectionLabel text="Session complete" tone="accent" />
      <View style={styles.xpBlock}>
        <View style={styles.numberStack}>
          <Text
            testID="celebrate-xp"
            style={[styles.xp, !done && styles.hidden]}
            accessibilityLabel={`${xp.total} XP earned`}
          >{`+${xp.total} XP`}</Text>
          {done ? null : (
            <Text
              style={[styles.xp, styles.ticker]}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >{`+${Math.round(xpShown)} XP`}</Text>
          )}
        </View>
        <View style={styles.chips}>
          <View testID="celebrate-chip-session" style={styles.chip}>
            <Text style={styles.chipText}>{`Session +${xp.base}`}</Text>
          </View>
          <View testID="celebrate-chip-performance" style={styles.chip}>
            <Text style={styles.chipText}>{`Performance +${xp.performance}`}</Text>
          </View>
        </View>
      </View>

      <View style={styles.levelBlock}>
        <View style={styles.levelRow}>
          <Text testID="celebrate-level" style={styles.levelText}>{`Lv ${after.level} · ${after.title}`}</Text>
          <Text style={styles.levelXp}>{`${after.intoLevel} / ${after.levelSize} XP`}</Text>
        </View>
        <View
          testID="celebrate-xpbar"
          style={styles.track}
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: PERCENT, now: Math.round(toFrac * PERCENT) }}
        >
          <View style={[styles.fill, { width: `${Math.max(0, Math.min(1, barFrac)) * PERCENT}%` }]} />
        </View>
        {leveledUp ? (
          <View testID="celebrate-levelup" style={styles.levelUp}>
            <Icon name="trophy" size={feedTokens.flameSize - spacing.sm} color={colors.crownGold} />
            <Text style={styles.levelUpText}>{`Level up! Lv ${after.level} · ${after.title}`}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.tiles}>
        <View testID="celebrate-streak" style={styles.tile}>
          <Animated.View style={{ transform: [{ scale: pulse }] }}>
            <Flame size={feedTokens.flameSize} color={colors.warning} />
          </Animated.View>
          <View style={styles.tileText}>
            <Text style={styles.tileValue}>{`${streak}-day streak`}</Text>
            <Text style={styles.tileSub}>{streak > 1 ? 'Keep it alive tomorrow' : 'Day one. Come back tomorrow'}</Text>
          </View>
        </View>
        <View testID="celebrate-goal" style={styles.tile}>
          <GoalRing progress={goal.progress} met={goal.met} />
          <View style={styles.tileText}>
            <Text style={styles.tileValue}>{goal.met ? 'Goal met' : 'Daily goal'}</Text>
            <Text style={styles.tileSub}>{`${Math.min(goal.earned, goal.goal)} / ${goal.goal} XP today`}</Text>
          </View>
        </View>
      </View>

      <View style={styles.quote}>
        <View style={styles.quoteRail} />
        <Text testID="celebrate-coach" style={styles.quoteText}>
          {coachLine(latest)}
        </Text>
      </View>

      <HudButton testID="celebrate-continue" label="Continue" icon="arrow" onPress={onContinue} />
    </HudPanel>
  );
}

const styles = StyleSheet.create({
  panel: { gap: spacing.lg, padding: spacing.xl },
  xpBlock: { gap: spacing.sm },
  numberStack: { alignItems: 'flex-start', justifyContent: 'center' },
  xp: {
    color: colors.accent,
    fontFamily: typography.family.display,
    fontSize: typography.size.displayLg,
    fontWeight: typography.weight.black,
    letterSpacing: typography.letterSpacing.tight,
    ...typography.tabular,
  },
  hidden: { opacity: 0 },
  ticker: { position: 'absolute', left: 0 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: borders.hairline,
    borderColor: colors.accentBorder,
    backgroundColor: colors.accentWash,
  },
  chipText: {
    color: colors.textPrimary,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    fontWeight: typography.weight.bold,
    ...typography.tabular,
  },
  levelBlock: { gap: spacing.sm },
  levelRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.md },
  levelText: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.title,
    fontWeight: typography.weight.black,
  },
  levelXp: {
    color: colors.textSecondary,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    ...typography.tabular,
  },
  track: {
    height: feedTokens.xpBarHeight,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceHigh,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: radii.pill, backgroundColor: colors.accent },
  levelUp: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: borders.hairline,
    borderColor: colors.crownGold,
    backgroundColor: colors.surfaceHigh,
  },
  levelUpText: {
    color: colors.crownGold,
    fontFamily: typography.family.display,
    fontSize: typography.size.lead,
    fontWeight: typography.weight.black,
  },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tile: {
    flexGrow: 1,
    flexBasis: feedTokens.sideColumnWidth / 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: borders.hairline,
    borderColor: colors.border,
    backgroundColor: colors.surfaceHigh,
  },
  tileText: { flexShrink: 1, gap: spacing.xxs },
  tileValue: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.lead,
    fontWeight: typography.weight.black,
  },
  tileSub: { color: colors.textSecondary, fontSize: typography.size.caption },
  ringCentre: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  quote: { flexDirection: 'row', gap: spacing.md },
  quoteRail: { width: sizes.accentRail, borderRadius: radii.pill, backgroundColor: colors.telemetry },
  quoteText: { flex: 1, color: colors.textPrimary, fontSize: typography.size.lead },
});
