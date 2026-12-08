import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { HudPanel, SectionLabel } from '../HudPrimitives';
import { summarizeProgress, localDay } from '../../domain/progress';
import type { DrillResult } from '../../types/contracts';
import { colors, feedTokens, radii, spacing, typography } from '../../theme/tokens';

const WEEK_DAYS = 7;
const PERCENT = 100;

export interface WeekFigures {
  readonly sessions: number;
  readonly xp: number;
  readonly streak: number;
  readonly days: readonly number[];
}

/** Last 7 local days from the shared progress summary. */
export function weekFigures(results: readonly DrillResult[], now: Date): WeekFigures {
  const summary = summarizeProgress(results, now);
  const today = localDay(now);
  const sessions = results.filter((r) => {
    const t = Date.parse(r.startedAt);
    if (!Number.isFinite(t)) return false;
    const age = today - localDay(new Date(t));
    return age >= 0 && age < WEEK_DAYS;
  }).length;
  return {
    sessions,
    xp: summary.week.reduce((a, b) => a + b, 0),
    streak: summary.streakDays,
    days: summary.week,
  };
}

export function weekLine(f: WeekFigures): string {
  if (f.sessions === 0) return 'This week: no sessions yet · your first one starts a streak';
  const s = f.sessions === 1 ? 'session' : 'sessions';
  return `This week: ${f.sessions} ${s} · ${f.xp} XP · ${f.streak}-day streak`;
}

export function WeekSummary({ results, now }: { results: readonly DrillResult[]; now: Date }) {
  const f = weekFigures(results, now);
  const max = Math.max(...f.days, 1);
  return (
    <HudPanel testID="feed-week" title="Your week" tone="telemetry">
      <Text testID="feed-week-line" style={styles.line}>
        {weekLine(f)}
      </Text>
      <View style={styles.bars} accessibilityLabel="XP per day, last 7 days" accessible>
        {f.days.map((d, i) => (
          <View
            // eslint-disable-next-line react/no-array-index-key
            key={i}
            style={[
              styles.bar,
              {
                height: `${Math.max(feedTokens.sparkMinBar, (d / max) * PERCENT)}%`,
                backgroundColor: d > 0 ? colors.accent : colors.surfaceHigh,
              },
            ]}
          />
        ))}
      </View>
      <SectionLabel text="Last 7 days" />
    </HudPanel>
  );
}

const styles = StyleSheet.create({
  line: {
    color: colors.textPrimary,
    fontSize: typography.size.bodyLg,
    fontWeight: typography.weight.bold,
  },
  bars: { height: feedTokens.weekBarHeight, flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs },
  bar: { flex: 1, borderRadius: radii.sm },
});
