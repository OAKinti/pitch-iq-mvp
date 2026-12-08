import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { SectionLabel, useIsWide } from '../HudPrimitives';
import type { DrillType } from '../../types/contracts';
import { borders, colors, drillfxTokens as fx, radii, shadows, spacing, typography } from '../../theme/tokens';
import {
  XP_RANGE_TEXT,
  comboLevel,
  comboMeter,
  crossedMilestone,
  legSegments,
  sessionProgress,
  toastFor,
  touchesToNextCombo,
  xpPreview,
} from './helpers';
import { useReducedMotionFlag } from './useReducedMotionFlag';

/* ───────────────────────── combo counter ───────────────────────── */

/**
 * The big touch counter with its combo chip, milestone burst and (for the shuttle) leg segments.
 * `live-counter` keeps the plain count so existing tests and Maestro flows read it unchanged.
 * Presentation only: it reads the snapshot values and never calls back into the drill.
 */
export function ComboCounter({
  drill,
  count,
  elapsedLabel,
  running,
}: {
  drill: DrillType;
  count: number;
  elapsedLabel: string;
  running: boolean;
}) {
  const isBall = drill === 'ball_mastery';
  const reduced = useReducedMotionFlag();
  const scale = useSharedValue(1);
  const burstScale = useSharedValue(1);
  const prev = useRef(count);
  const [burst, setBurst] = useState<string | null>(null);
  const burstTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const before = prev.current;
    prev.current = count;
    if (!running || count <= before) {
      if (count < before) setBurst(null);
      return;
    }
    if (!reduced) {
      scale.value = withSequence(
        withTiming(fx.pop.scale, { duration: fx.pop.upMs }),
        withTiming(1, { duration: fx.pop.downMs }),
      );
    }
    if (!isBall) return;
    const hit = crossedMilestone(before, count);
    if (!hit) return;
    setBurst(hit.label);
    if (!reduced) {
      burstScale.value = withSequence(
        withTiming(fx.pop.scale, { duration: fx.pop.upMs }),
        withTiming(1, { duration: fx.pop.downMs }),
      );
    }
    if (burstTimer.current) clearTimeout(burstTimer.current);
    burstTimer.current = setTimeout(() => setBurst(null), fx.burstMs);
  }, [count, running, reduced, isBall, scale, burstScale]);
  useEffect(
    () => () => {
      if (burstTimer.current) clearTimeout(burstTimer.current);
    },
    [],
  );

  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const burstStyle = useAnimatedStyle(() => ({ transform: [{ scale: burstScale.value }] }));
  const level = comboLevel(count);

  return (
    <View testID="drillfx-combo" style={styles.counterCard}>
      <SectionLabel text={isBall ? 'Touches' : 'Legs'} tone="muted" />
      <Animated.View style={popStyle}>
        <Text testID="live-counter" style={styles.bigCounter}>
          {String(count)}
        </Text>
      </Animated.View>
      <Text style={styles.counterTimer}>{elapsedLabel}</Text>

      {isBall ? (
        <View style={styles.comboRow}>
          {level >= 2 ? (
            <View testID="drillfx-combo-chip" style={styles.comboChip}>
              <Text style={styles.comboChipText}>{`x${level} Combo`}</Text>
            </View>
          ) : (
            <Text testID="drillfx-combo-hint" style={styles.comboHint}>
              {`${touchesToNextCombo(count)} touches to x2 Combo`}
            </Text>
          )}
          <View style={styles.meterTrack}>
            <View
              testID="drillfx-combo-meter"
              style={[styles.meterFill, { width: `${comboMeter(count) * 100}%` }]}
            />
          </View>
          <View style={styles.burstSlot}>
            {burst ? (
              <Animated.View style={burstStyle}>
                <Text testID="drillfx-burst" style={styles.burstText}>
                  {burst}
                </Text>
              </Animated.View>
            ) : null}
          </View>
        </View>
      ) : (
        <LegSegments count={count} />
      )}
    </View>
  );
}

export function LegSegments({ count }: { count: number }) {
  const segs = legSegments(count);
  const done = segs.filter(Boolean).length;
  return (
    <View
      testID="drillfx-legs"
      accessible
      accessibilityLabel={`Legs completed ${done} of ${segs.length}`}
      style={styles.segRow}
    >
      {segs.map((on, i) => (
        <View
          // eslint-disable-next-line react/no-array-index-key
          key={i}
          testID={`drillfx-leg-${i}`}
          style={[styles.seg, on && styles.segOn]}
        />
      ))}
    </View>
  );
}

/* ───────────────────────── session progress bar ───────────────────────── */

/** Lesson-style progress bar across the top of the session, with the XP preview at its end. */
export function SessionProgressBar({
  drill,
  elapsedMs,
  count,
  running,
  complete,
}: {
  drill: DrillType;
  elapsedMs: number;
  count: number;
  running: boolean;
  complete: boolean;
}) {
  const p = sessionProgress(drill, elapsedMs, count, complete);
  const active = running || complete;
  const xp = active ? `\u2248 +${xpPreview(drill, count, p)} XP` : XP_RANGE_TEXT;
  const pct = Math.round(p * 100);
  return (
    <View testID="drillfx-session" style={styles.sessionWrap}>
      <View style={styles.sessionHead}>
        <SectionLabel text={complete ? 'Session complete' : running ? 'Session' : 'Ready'} tone="muted" />
        <Text testID="drillfx-xp" style={styles.xpText}>
          {xp}
        </Text>
      </View>
      <View
        testID="drillfx-session-track"
        accessibilityRole="progressbar"
        accessibilityLabel="Drill progress"
        accessibilityValue={{ min: 0, max: 100, now: pct }}
        style={styles.sessionTrack}
      >
        <View testID="drillfx-session-fill" style={[styles.sessionFill, { width: `${pct}%` }]} />
      </View>
    </View>
  );
}

/* ───────────────────────── encouragement toast ───────────────────────── */

/**
 * One short line at most every ~6 s of drill time, visual only. Rate limiting uses the drill's own
 * elapsed clock, so it needs no audio hook and never touches the cue player or the coach captions.
 */
export function useEncouragement({
  drill,
  running,
  count,
  elapsedMs,
  progress,
}: {
  drill: DrillType;
  running: boolean;
  count: number;
  elapsedMs: number;
  progress: number;
}): string | null {
  const [text, setText] = useState<string | null>(null);
  const shown = useRef<Set<string>>(new Set());
  const lastAt = useRef<number>(Number.NEGATIVE_INFINITY);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!running) {
      shown.current = new Set();
      lastAt.current = Number.NEGATIVE_INFINITY;
      return;
    }
    if (elapsedMs - lastAt.current < fx.toast.minGapMs) return;
    const pick = toastFor(drill, count, progress, shown.current);
    if (!pick) return;
    pick.consumes.forEach((k) => shown.current.add(k));
    lastAt.current = elapsedMs;
    setText(pick.text);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setText(null), fx.toast.visibleMs);
  }, [drill, running, count, elapsedMs, progress]);

  useEffect(() => {
    if (!running) setText(null);
  }, [running]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return text;
}

export function EncouragementToast({ text }: { text: string | null }) {
  const reduced = useReducedMotionFlag();
  const rise = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    rise.value = reduced ? 1 : withTiming(text ? 1 : 0, { duration: fx.pop.downMs });
  }, [text, reduced, rise]);
  const anim = useAnimatedStyle(() => ({
    opacity: rise.value,
    transform: [{ translateY: (1 - rise.value) * -spacing.sm }],
  }));
  if (!text) return null;
  return (
    <View pointerEvents="none" style={styles.toastLayer}>
      <Animated.View
        testID="drillfx-toast"
        accessibilityLiveRegion="polite"
        style={[styles.toast, anim]}
      >
        <Text style={styles.toastText}>{text}</Text>
      </Animated.View>
    </View>
  );
}

/* ───────────────────────── today strip (start view) ───────────────────────── */

const FLAME_PATH = 'M12 2c.6 3.6 4.5 5.6 4.5 10.2A4.5 4.5 0 0 1 12 17a4.5 4.5 0 0 1-4.5-4.8c0-1.8.9-3 1.9-3.9.1 1.6.8 2.4 1.6 2.6C10.6 8 11 4.6 12 2z';
const FLAME_CORE = 'M12 22a6.5 6.5 0 0 1-6.5-6.5C5.5 12 7.4 10.4 8 9c.3 2.1 1.4 3.2 2.5 3.6C10.4 10.4 11 8.2 12 6c.6 2.6 3.3 4.2 4.8 7 .3.8.2 1.6.2 2.5A6.5 6.5 0 0 1 12 22z';

export function FlameGlyph({ size = fx.flameSize, lit = true }: { size?: number; lit?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      <Path d={FLAME_CORE} fill={lit ? fx.colors.flame : colors.borderStrong} />
      {lit ? <Path d={FLAME_PATH} fill={fx.colors.flameCore} /> : null}
    </Svg>
  );
}

export function ProgressRing({
  progress,
  size = fx.ringSize,
  stroke = fx.ringStroke,
  testID,
}: {
  progress: number;
  size?: number;
  stroke?: number;
  testID?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.min(1, Math.max(0, progress));
  const mid = size / 2;
  return (
    <Svg testID={testID} width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Circle cx={mid} cy={mid} r={r} stroke={fx.colors.ringTrack} strokeWidth={stroke} fill="none" />
      <Circle
        cx={mid}
        cy={mid}
        r={r}
        stroke={fx.colors.ring}
        strokeWidth={stroke}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={`${c} ${c}`}
        strokeDashoffset={c * (1 - p)}
        rotation={-90}
        origin={`${mid}, ${mid}`}
      />
    </Svg>
  );
}

/** "Today" strip on the drill start view: streak, daily goal ring and what this drill is worth. */
export function TodayStrip({
  streak,
  earned,
  goal,
  progress,
  met,
}: {
  streak: number;
  earned: number;
  goal: number;
  progress: number;
  met: boolean;
}) {
  const line =
    streak > 0
      ? `${streak} ${streak === 1 ? 'day' : 'days'} in a row. Your touch is getting sharper.`
      : 'Day one starts here. One drill lights your streak.';
  const wide = useIsWide();
  return (
    <View testID="drillfx-today" style={[styles.today, wide && styles.todayWide]}>
      <View style={[styles.todayStreak, wide && styles.todayCell]}>
        <FlameGlyph lit={streak > 0} />
        <View style={styles.todayText}>
          <Text testID="drillfx-streak" style={styles.todayBig}>
            {streak > 0 ? `${streak} day streak` : 'No streak yet'}
          </Text>
          <Text style={styles.todayLine}>{line}</Text>
        </View>
      </View>
      <View style={[styles.todayGoal, wide && styles.todayCell]}>
        <View style={styles.ringBox}>
          <ProgressRing testID="drillfx-goal-ring" progress={progress} />
        </View>
        <View style={styles.todayText}>
          <SectionLabel text="Daily goal" tone={met ? 'accent' : 'muted'} />
          <Text testID="drillfx-goal-text" style={styles.todayBig}>
            {met ? 'Goal met' : `${earned} / ${goal} XP`}
          </Text>
          <Text testID="drillfx-xp-range" style={styles.todayLine}>
            {`Complete this drill: ${XP_RANGE_TEXT}`}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  counterCard: {
    backgroundColor: colors.surfaceRaised,
    borderWidth: borders.hairline,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.xs,
  },
  bigCounter: {
    color: colors.accent,
    fontFamily: typography.family.display,
    fontSize: typography.size.hero,
    fontWeight: typography.weight.black,
    textShadowColor: colors.accentGlow,
    textShadowRadius: spacing.xl,
    ...typography.tabular,
  },
  counterTimer: {
    color: colors.telemetry,
    fontFamily: typography.family.mono,
    fontSize: typography.size.bodyLg,
    ...typography.tabular,
  },
  comboRow: { alignSelf: 'stretch', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  comboChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: borders.hairline,
    borderColor: colors.accent,
    backgroundColor: colors.accentDim,
    boxShadow: shadows.glowAccentSoft,
  },
  comboChipText: {
    color: colors.accent,
    fontFamily: typography.family.display,
    fontSize: typography.size.title,
    fontWeight: typography.weight.black,
    letterSpacing: typography.letterSpacing.wide,
  },
  comboHint: {
    color: colors.textMuted,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    letterSpacing: typography.letterSpacing.wide,
  },
  meterTrack: {
    alignSelf: 'stretch',
    height: fx.segmentHeight / 2,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceHigh,
    overflow: 'hidden',
  },
  meterFill: { height: '100%', backgroundColor: colors.accent },
  burstSlot: { minHeight: typography.size.title * typography.lineHeight.snug, justifyContent: 'center' },
  burstText: {
    color: colors.crownGold,
    fontFamily: typography.family.display,
    fontSize: typography.size.title,
    fontWeight: typography.weight.black,
    letterSpacing: typography.letterSpacing.wide,
  },
  segRow: { alignSelf: 'stretch', flexDirection: 'row', gap: spacing.xs, marginTop: spacing.sm },
  seg: {
    flex: 1,
    height: fx.segmentHeight,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceHigh,
    borderWidth: borders.hairline,
    borderColor: colors.borderStrong,
  },
  segOn: { backgroundColor: colors.accent, borderColor: colors.accent },

  sessionWrap: { gap: spacing.xs },
  sessionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  xpText: {
    color: colors.crownGold,
    fontFamily: typography.family.mono,
    fontSize: typography.size.body,
    fontWeight: typography.weight.bold,
    ...typography.tabular,
  },
  sessionTrack: {
    height: fx.progressHeight,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceHigh,
    overflow: 'hidden',
  },
  sessionFill: { height: '100%', borderRadius: radii.pill, backgroundColor: colors.accent },

  toastLayer: {
    position: 'absolute',
    top: fx.toast.offset,
    left: fx.toast.offset,
    right: fx.toast.offset,
    alignItems: 'center',
  },
  toast: {
    maxWidth: fx.toast.maxWidth,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.scrim,
    borderWidth: borders.hairline,
    borderColor: colors.accentBorder,
  },
  toastText: {
    color: colors.textPrimary,
    fontSize: typography.size.body,
    fontWeight: typography.weight.medium,
    textAlign: 'center',
  },

  today: {
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: borders.hairline,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    boxShadow: shadows.card,
  },
  todayWide: { flexDirection: 'row', alignItems: 'center', gap: spacing.xl },
  todayCell: { flex: 1 },
  todayStreak: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  todayGoal: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  ringBox: { width: fx.ringSize, height: fx.ringSize },
  todayText: { flexShrink: 1, gap: spacing.xxs },
  todayBig: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.title,
    fontWeight: typography.weight.black,
  },
  todayLine: {
    color: colors.textSecondary,
    fontSize: typography.size.body,
    lineHeight: typography.size.body * typography.lineHeight.normal,
  },
});
