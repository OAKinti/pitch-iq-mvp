import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { Avatar, HudPanel, focusRingStyle, useInteractive } from '../HudPrimitives';
import type { FeedEntry } from './feedCopy';
import { borders, colors, feedTokens, radii, spacing, typography } from '../../theme/tokens';

const PERCENT = 100;

/** Tiny bar chart drawn with Views. Newest/peak bar is lime, the rest are cyan. */
export function Sparkbars({ bars, testID, label }: { bars: readonly number[]; testID?: string; label: string }) {
  const max = Math.max(...bars, 1);
  const peak = bars.indexOf(Math.max(...bars));
  return (
    <View testID={testID} style={styles.spark} accessibilityLabel={label} accessible>
      {bars.map((b, i) => (
        <View
          // eslint-disable-next-line react/no-array-index-key
          key={i}
          style={[
            styles.sparkBar,
            {
              height: `${Math.max(feedTokens.sparkMinBar, (b / max) * PERCENT)}%`,
              backgroundColor: i === peak ? colors.accent : colors.telemetryDim,
              borderColor: i === peak ? colors.accent : colors.telemetryBorder,
            },
          ]}
        />
      ))}
    </View>
  );
}

function ThumbIcon({ color, filled }: { color: string; filled: boolean }) {
  return (
    <Svg width={feedTokens.flameSize / 2 + spacing.xs} height={feedTokens.flameSize / 2 + spacing.xs} viewBox="0 0 24 24">
      <Path
        d="M7 11v9H4v-9zM7 11l4-8c1.7 0 3 1.3 3 3v3h5.2a2 2 0 0 1 2 2.3l-1.2 7a2 2 0 0 1-2 1.7H7"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        fill={filled ? color : 'none'}
      />
    </Svg>
  );
}

function CommentIcon({ color }: { color: string }) {
  return (
    <Svg width={feedTokens.flameSize / 2} height={feedTokens.flameSize / 2} viewBox="0 0 24 24">
      <Path
        d="M4 5h16v11H9l-5 4z"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}

export function KudosButton({ id, base }: { id: string; base: number }) {
  const reduced = useReducedMotion();
  const [given, setGiven] = useState(false);
  const scale = useRef(new Animated.Value(1)).current;
  const { focused, hovered, bind } = useInteractive();
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const toggle = () => {
    const next = !given;
    setGiven(next);
    if (reduced || !next) return;
    Animated.sequence([
      Animated.timing(scale, { toValue: feedTokens.kudosScale, duration: feedTokens.kudosPopMs, useNativeDriver: false }),
      Animated.timing(scale, { toValue: 1, duration: feedTokens.kudosPopMs, useNativeDriver: false }),
    ]).start();
  };
  const count = base + (given ? 1 : 0);
  const fg = given ? colors.textOnAccent : colors.textPrimary;
  return (
    <Pressable
      testID={`kudos-${id}`}
      accessibilityRole="button"
      accessibilityLabel={given ? `Kudos given, ${count}` : `Give kudos, ${count}`}
      accessibilityState={{ selected: given }}
      onPress={toggle}
      {...bind}
      style={[
        styles.kudos,
        given && styles.kudosOn,
        !given && hovered && styles.kudosHover,
        focused && focusRingStyle,
      ]}
    >
      <Animated.View style={[styles.kudosInner, { transform: [{ scale }] }]}>
        <ThumbIcon color={fg} filled={given} />
        <Text style={[styles.kudosText, { color: fg }]}>{given ? 'Kudos given' : 'Kudos'}</Text>
        <Text testID={`kudos-count-${id}`} style={[styles.kudosCount, { color: fg }]}>
          {count}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

/** One feed card: who, when, drill, the big stats, a tiny chart, kudos and comments. */
export function ActivityCard({ entry }: { entry: FeedEntry }) {
  return (
    <HudPanel testID={`feed-card-${entry.id}`} accent={entry.isMe} style={styles.card}>
      <View style={styles.head}>
        <Avatar name={entry.name} size={feedTokens.kudosHeight} tone={entry.isMe ? 'accent' : 'telemetry'} />
        <View style={styles.who}>
          <Text numberOfLines={1} style={[styles.name, entry.isMe && styles.nameMe]}>
            {entry.name}
          </Text>
          <Text style={styles.meta}>{`${entry.when} · ${entry.drill}`}</Text>
        </View>
        {entry.pb ? (
          <View testID={`pb-${entry.id}`} style={styles.pb} accessibilityLabel="Personal best">
            <View style={styles.pbDot} />
            <Text style={styles.pbText}>PB</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.stats}>
        {entry.stats.map((s) => (
          <View key={s.label} style={styles.stat}>
            <Text style={styles.statValue}>{s.value}</Text>
            <Text style={styles.statLabel}>{s.label.toUpperCase()}</Text>
          </View>
        ))}
      </View>

      <View style={styles.chart}>
        <Sparkbars bars={entry.bars} label={entry.barsLabel} testID={`spark-${entry.id}`} />
        <Text style={styles.statLabel}>{entry.barsLabel.toUpperCase()}</Text>
      </View>

      <View style={styles.actions}>
        {entry.isMe ? <Text style={styles.meta}>Your squad sees this after you share it.</Text> : <KudosButton id={entry.id} base={entry.kudos} />}
        {entry.isMe ? null : (
          <View style={styles.comments} accessibilityLabel={`${entry.comments} comments`} accessible>
            <CommentIcon color={colors.textSecondary} />
            <Text testID={`comments-${entry.id}`} style={styles.commentCount}>
              {entry.comments}
            </Text>
          </View>
        )}
      </View>
    </HudPanel>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  who: { flex: 1, gap: spacing.xxs },
  name: {
    color: colors.textPrimary,
    fontSize: typography.size.bodyLg,
    fontWeight: typography.weight.bold,
  },
  nameMe: { color: colors.accent },
  meta: { color: colors.textSecondary, fontSize: typography.size.caption },
  pb: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    borderRadius: radii.pill,
    borderWidth: borders.hairline,
    borderColor: colors.crownGold,
    backgroundColor: colors.surfaceHigh,
  },
  pbDot: { width: feedTokens.pbDot, height: feedTokens.pbDot, borderRadius: radii.pill, backgroundColor: colors.crownGold },
  pbText: {
    color: colors.crownGold,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    fontWeight: typography.weight.black,
    letterSpacing: typography.letterSpacing.wide,
  },
  stats: { flexDirection: 'row', gap: spacing.lg },
  stat: { flexShrink: 1, gap: spacing.xxs },
  statValue: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.headline,
    fontWeight: typography.weight.black,
    ...typography.tabular,
  },
  statLabel: {
    color: colors.textMuted,
    fontFamily: typography.family.mono,
    fontSize: typography.size.micro,
    letterSpacing: typography.letterSpacing.wide,
  },
  chart: { gap: spacing.xs },
  spark: {
    height: feedTokens.sparkHeight,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: feedTokens.sparkGap,
  },
  sparkBar: { flex: 1, borderRadius: radii.sm, borderWidth: borders.hairline },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, flexWrap: 'wrap' },
  kudos: {
    minHeight: feedTokens.kudosHeight,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    borderWidth: borders.hairline,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceHigh,
    justifyContent: 'center',
  },
  kudosHover: { borderColor: colors.accentBorder },
  kudosOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  kudosInner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  kudosText: { fontSize: typography.size.body, fontWeight: typography.weight.bold },
  kudosCount: {
    fontFamily: typography.family.mono,
    fontSize: typography.size.body,
    fontWeight: typography.weight.bold,
    ...typography.tabular,
  },
  comments: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  commentCount: {
    color: colors.textSecondary,
    fontFamily: typography.family.mono,
    fontSize: typography.size.body,
    ...typography.tabular,
  },
});
