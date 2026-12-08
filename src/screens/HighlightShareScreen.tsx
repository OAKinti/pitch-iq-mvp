import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';
import { HudButton, HudPanel, NavBackButton, OvrSticker, Pill, Reveal, ScreenFrame, SectionLabel, useIsWide } from '../components';
import { GradientFill } from '../components/GradientFill';
import { Icon } from '../components/Icon';
import { useNavigation } from '../navigation/NavigationContext';
import { useAppState } from '../state/AppStateContext';
import { selectPeakStreakWindow, summarizeProgress } from '../domain';
import type { Badge, DrillResult, HighlightWindow, OvrResult, PlayerPosition } from '../types/contracts';
import { borders, colors, radii, shadows, shareColors, sizes, spacing, typography } from '../theme/tokens';

const MS_PER_SECOND = 1000;
const MAX_SHARE_BADGES = 2;
const PERCENT = 100;

export interface ShareMessageInput {
  readonly ovr: OvrResult | null;
  readonly badges: readonly Badge[];
  readonly position?: PlayerPosition;
}

export function buildShareMessage({ ovr, badges, position }: ShareMessageInput): string {
  if (!ovr) {
    return 'Think you can beat it? Join my squad on PitchIQ.';
  }
  const pos = ovr.position ?? position;
  const metaParts = [ovr.band, pos].filter(Boolean);
  const meta = metaParts.length > 0 ? ` (${metaParts.join(' · ')})` : '';
  const topBadges = badges.slice(0, MAX_SHARE_BADGES).map((b) => b.label);
  const badgeSection = topBadges.length > 0 ? ` Badges: ${topBadges.join(', ')}.` : '';
  return `My PitchIQ OVR is ${ovr.ovr}${meta}.${badgeSection} Think you can beat it? Join my squad on PitchIQ.`;
}

function windowFor(result: DrillResult): HighlightWindow {
  const m = result.metrics;
  if (m.drillType === 'ball_mastery') return selectPeakStreakWindow(m.touchTimestampsMs, m.durationMs);
  let elapsed = 0;
  const boundaries = m.splitTimesMs.map((s) => (elapsed += s));
  return selectPeakStreakWindow(boundaries, m.totalTimeMs);
}

const seconds = (ms: number): string => (ms / MS_PER_SECOND).toFixed(1);

export function HighlightShareScreen() {
  const { results, ovr, badges, ageBracket, position, now } = useAppState();
  const nav = useNavigation();
  const wide = useIsWide();
  const [shared, setShared] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const progress = useMemo(() => summarizeProgress(results, now()), [results, now]);
  const latest = results.length > 0 ? results[results.length - 1] : undefined;
  const locked = ageBracket === null || ageBracket === 'under_13';
  const window = useMemo(() => (latest ? windowFor(latest) : null), [latest]);
  const totalMs = latest ? (latest.metrics.drillType === 'ball_mastery' ? latest.metrics.durationMs : latest.metrics.totalTimeMs) : 0;

  const shareCard = async () => {
    if (locked || !latest || !ovr) return;
    setShared(false);
    try {
      const message = buildShareMessage({ ovr, badges, position });
      const outcome = await Share.share({ message });
      if (outcome.action === Share.sharedAction && mounted.current) {
        setShared(true);
      }
    } catch {
      // Ignore native share sheet errors/cancellations.
    }
  };

  const preview = ovr ? (
    <HudPanel title="Card preview" glow>
      <View style={styles.stage}>
        <GradientFill stops={[shareColors.storyTop, shareColors.storyBottom]} />
        <View style={styles.stageSticker}>
          <OvrSticker ovr={ovr} badges={badges} />
        </View>
        <View style={styles.stageTag}>
          <Pill label="What your friends see" tone="telemetry" icon="share" />
        </View>
      </View>
      {results.length > 0 ? (
        <View testID="share-progress-chip" style={styles.chipRow}>
          <Pill label={`Lv ${progress.level.level} · ${progress.level.title}`} tone="accent" icon="trophy" />
          {progress.streakDays > 0 ? <Pill label={`${progress.streakDays}-day streak`} tone="telemetry" icon="train" /> : null}
        </View>
      ) : null}
    </HudPanel>
  ) : (
    <HudPanel>
      <View style={styles.emptyIcon}>
        <Icon name="card" size={sizes.iconLg} color={colors.textMuted} />
      </View>
      <Text style={styles.body}>Your share card appears here once you have a rating.</Text>
    </HudPanel>
  );

  const startFrac = window && totalMs > 0 ? Math.min(1, window.startMs / totalMs) : 0;
  const spanFrac = window && totalMs > 0 ? Math.max(0.04, Math.min(1 - startFrac, (window.endMs - window.startMs) / totalMs)) : 0;

  const peak =
    !latest || !window ? (
      <HudPanel>
        <View style={styles.emptyIcon}>
          <Icon name="play" size={sizes.iconLg} color={colors.textMuted} />
        </View>
        <Text testID="highlight-empty" style={styles.body}>
          No drill yet. Finish a drill to generate a highlight window.
        </Text>
        <HudButton testID="share-to-combine" label="Start a drill" icon="train" variant="secondary" onPress={() => (nav.reset ? nav.reset('Combine') : nav.goBack())} />
      </HudPanel>
    ) : (
      <HudPanel title="Peak window" accent>
        <Text testID="highlight-window" style={styles.window}>
          {`Peak streak ${seconds(window.startMs)} s – ${seconds(window.endMs)} s · ${window.eventCount} ${
            latest.drillType === 'ball_mastery' ? 'touches' : 'legs'
          }`}
        </Text>
        <View style={styles.timeline} accessibilityLabel="Where the peak streak sits in your drill">
          <View style={[styles.timelineSpan, { left: `${startFrac * PERCENT}%`, width: `${spanFrac * PERCENT}%` }]} />
        </View>
        <View style={styles.timelineLabels}>
          <SectionLabel text="0 s" />
          <SectionLabel text={`${seconds(totalMs)} s`} />
        </View>
      </HudPanel>
    );

  const actions = (
    <HudPanel title="Share" tone="accent">
      <Text style={styles.body}>Post your card to Stories, send it to the group chat, or drop it in your squad.</Text>
      <HudButton
        testID="share-card"
        label="Share my card"
        variant="primary"
        icon="share"
        onPress={() => void shareCard()}
        disabled={!latest || !ovr || locked}
      />
      {locked ? (
        <View style={styles.lockedRow}>
          <Icon name="lock" size={sizes.iconSm} color={colors.textSecondary} />
          <Text testID="share-age-locked" style={styles.lockedText}>
            Sharing is off for under-13 profiles.
          </Text>
        </View>
      ) : null}
      {shared ? (
        <View style={styles.doneRow}>
          <Icon name="check" size={sizes.iconSm} color={colors.telemetry} />
          <Text testID="share-done" style={styles.done}>
            Shared
          </Text>
        </View>
      ) : null}
      <HudButton testID="share-squad" label="Open squad" variant="secondary" icon="squad" onPress={() => nav.navigate('GroupSession')} />
    </HudPanel>
  );

  return (
    <ScreenFrame testID="screen-highlight" kicker="Highlight export" title="Share your best streak">
      <NavBackButton />
      {wide ? (
        <View style={styles.rowWide}>
          <View style={styles.leftCol}>
            <Reveal index={0}>{preview}</Reveal>
          </View>
          <View style={styles.rightCol}>
            <Reveal index={1}>{peak}</Reveal>
            <Reveal index={2}>{actions}</Reveal>
          </View>
        </View>
      ) : (
        <>
          <Reveal index={0}>{preview}</Reveal>
          <Reveal index={1}>{peak}</Reveal>
          <Reveal index={2}>{actions}</Reveal>
        </>
      )}
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  body: { color: colors.textSecondary, fontSize: typography.size.body },
  rowWide: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xl },
  leftCol: { flex: 3 },
  rightCol: { flex: 2, gap: spacing.lg },
  stage: {
    borderRadius: radii.lg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: spacing.section,
    paddingBottom: spacing.xxl,
    paddingHorizontal: spacing.lg,
    borderWidth: borders.hairline,
    borderColor: colors.border,
  },
  stageSticker: { width: '100%', alignItems: 'center', marginBottom: spacing.xl },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  stageTag: { position: 'absolute', top: spacing.md, left: spacing.md },
  emptyIcon: {
    width: sizes.avatarLg,
    height: sizes.avatarLg,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceHigh,
    borderWidth: borders.hairline,
    borderColor: colors.borderStrong,
  },
  window: {
    color: colors.accent,
    fontFamily: typography.family.mono,
    fontSize: typography.size.lead,
    fontWeight: typography.weight.bold,
    ...typography.tabular,
  },
  timeline: {
    height: sizes.progressHeight,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceHigh,
    overflow: 'hidden',
  },
  timelineSpan: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
    boxShadow: shadows.glowAccentSoft,
  },
  timelineLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  lockedRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  lockedText: { color: colors.textSecondary, fontSize: typography.size.body, flexShrink: 1 },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  done: {
    color: colors.telemetry,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
  },
});
