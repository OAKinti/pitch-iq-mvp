import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import type { ProgressSummary } from '../../domain/progress';
import { HudPanel, SectionLabel } from '../HudPrimitives';
import { Icon } from '../Icon';
import { borders, careerTokens, colors, radii, sizes, spacing, typography } from '../../theme/tokens';
import { useEased } from './motion';


function Stat({ label, value, testID }: { label: string; value: string; testID: string }) {
  return (
    <View style={styles.stat}>
      <Text testID={testID} style={styles.statValue}>
        {value}
      </Text>
      <SectionLabel text={label} />
    </View>
  );
}

function WeekChart({ week, labels, goal }: { week: readonly number[]; labels: readonly string[]; goal: number }) {
  const reduced = useReducedMotion();
  const grow = useEased(1, reduced);
  const top = Math.max(goal, ...week, 1);
  const last = week.length - 1;
  return (
    <View
      testID="home-week-chart"
      accessibilityLabel={`XP this week: ${week.join(', ')}`}
      style={styles.chart}
    >
      {week.map((xp, i) => {
        const h = Math.max(careerTokens.sizes.chartBarMin, (xp / top) * careerTokens.sizes.chartHeight * grow);
        const today = i === last;
        return (
          <View key={`d${i}`} style={styles.chartCol}>
            <View style={styles.chartSlot}>
              <View
                testID={`home-week-bar-${i}`}
                style={[
                  styles.bar,
                  { height: h },
                  xp > 0 && styles.barLive,
                  today && xp > 0 && styles.barToday,
                ]}
              />
            </View>
            <Text style={[styles.dayLabel, today && styles.dayToday]}>{labels[i]}</Text>
          </View>
        );
      })}
    </View>
  );
}

export function CareerCard({
  ovr,
  potential,
  summary,
  labels,
}: {
  ovr: number | null;
  potential: number | null;
  summary: ProgressSummary;
  labels: readonly string[];
}) {
  const hasOvr = ovr !== null && potential !== null;
  return (
    <HudPanel title="Career" testID="home-career" tone="telemetry" style={styles.panel}>
      <View style={styles.ovrRow}>
        <View style={styles.ovrBlock}>
          <SectionLabel text="Overall" />
          <Text testID="home-ovr" style={styles.ovrNum}>
            {hasOvr ? ovr.toFixed(1) : '--'}
          </Text>
        </View>
        <Icon name="arrow" size={sizes.iconMd} color={colors.textMuted} />
        <View style={styles.ovrBlock}>
          <SectionLabel text="Potential" tone="accent" />
          <Text testID="home-potential" style={[styles.ovrNum, styles.potentialNum]}>
            {hasOvr ? String(potential) : '--'}
          </Text>
        </View>
      </View>
      <View testID="home-potential-track" style={styles.track}>
        {hasOvr ? (
          <>
            <View style={[styles.potentialFill, { width: `${potential}%` }]} />
            <View style={[styles.ovrFill, { width: `${ovr}%` }]} />
          </>
        ) : null}
      </View>
      <Text style={styles.note}>
        {hasOvr
          ? `Steady training could take you to ${potential}. Potential is an estimate from your age and sessions.`
          : 'Finish a drill to unlock your rating and your potential.'}
      </Text>

      <View style={styles.divider} />
      <SectionLabel text="XP this week" />
      <WeekChart week={summary.week} labels={labels} goal={summary.today.goal} />

      <View style={styles.statRow}>
        <Stat testID="home-sessions" label="Sessions" value={String(summary.sessions)} />
        <Stat testID="home-best-streak" label="Best streak" value={`${summary.bestStreakDays} d`} />
        <Stat testID="home-total-xp" label="Total XP" value={String(summary.totalXp)} />
      </View>
    </HudPanel>
  );
}

const styles = StyleSheet.create({
  panel: { padding: spacing.lg, gap: spacing.md },
  ovrRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  ovrBlock: { gap: spacing.xs },
  ovrNum: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.displayLg,
    fontWeight: typography.weight.black,
    letterSpacing: typography.letterSpacing.display,
    lineHeight: typography.size.displayLg * typography.lineHeight.tight,
    ...typography.tabular,
  },
  potentialNum: { color: colors.accent },
  track: {
    height: careerTokens.sizes.potentialTrack,
    borderRadius: radii.pill,
    backgroundColor: careerTokens.colors.trackIdle,
    overflow: 'hidden',
  },
  potentialFill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: colors.accentBorder,
  },
  ovrFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.accent },
  note: { color: colors.textSecondary, fontSize: typography.size.body, lineHeight: typography.size.body * typography.lineHeight.normal },
  divider: { height: borders.hairline, backgroundColor: colors.border },
  chart: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  chartCol: { flex: 1, alignItems: 'center', gap: spacing.xs },
  chartSlot: { height: careerTokens.sizes.chartHeight, justifyContent: 'flex-end', alignItems: 'center', width: '100%' },
  bar: {
    width: careerTokens.sizes.chartBar,
    maxWidth: '100%',
    borderRadius: radii.sm,
    backgroundColor: careerTokens.colors.trackIdle,
  },
  barLive: { backgroundColor: colors.telemetry },
  barToday: { backgroundColor: colors.accent },
  dayLabel: {
    color: colors.textMuted,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
  },
  dayToday: { color: colors.accent },
  statRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  stat: { gap: spacing.xxs },
  statValue: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.heading,
    fontWeight: typography.weight.black,
    ...typography.tabular,
  },
});
