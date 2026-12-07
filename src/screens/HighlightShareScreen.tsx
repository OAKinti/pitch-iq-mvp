import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Share, StyleSheet, Text } from 'react-native';
import { HudButton, HudPanel, NavBackButton, OvrSticker, ScreenFrame } from '../components';
import { useAppState } from '../state/AppStateContext';
import { selectPeakStreakWindow } from '../domain';
import type { Badge, DrillResult, HighlightWindow, OvrResult, PlayerPosition } from '../types/contracts';
import { colors, spacing, typography } from '../theme/tokens';

const MS_PER_SECOND = 1000;
const MAX_SHARE_BADGES = 2;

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
  const { results, ovr, badges, ageBracket, position } = useAppState();
  const [shared, setShared] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const latest = results.length > 0 ? results[results.length - 1] : undefined;
  const locked = ageBracket === null || ageBracket === 'under_13';
  const window = useMemo(() => (latest ? windowFor(latest) : null), [latest]);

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

  return (
    <ScreenFrame testID="screen-highlight" kicker="Highlight export" title="Share your best streak">
      <NavBackButton />
      {!latest || !window ? (
        <Text testID="highlight-empty" style={styles.body}>
          No drill yet. Finish a drill to generate a highlight window.
        </Text>
      ) : (
        <HudPanel title="Peak window" accent>
          <Text testID="highlight-window" style={styles.window}>
            {`Peak streak ${seconds(window.startMs)} s – ${seconds(window.endMs)} s · ${window.eventCount} ${
              latest.drillType === 'ball_mastery' ? 'touches' : 'legs'
            }`}
          </Text>
        </HudPanel>
      )}

      {ovr ? (
        <HudPanel title="Sticker">
          <OvrSticker ovr={ovr} badges={badges} />
        </HudPanel>
      ) : null}

      <HudPanel title="Share">
        <HudButton
          testID="share-card"
          label="Share my card"
          variant="primary"
          onPress={() => void shareCard()}
          disabled={!latest || !ovr || locked}
        />
        {locked ? (
          <Text testID="share-age-locked" style={styles.body}>
            Sharing is off for under-13 profiles.
          </Text>
        ) : null}
        {shared ? (
          <Text testID="share-done" style={styles.done}>
            Shared
          </Text>
        ) : null}
      </HudPanel>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  body: { color: colors.textSecondary, fontSize: typography.size.body },
  window: {
    color: colors.accent,
    fontFamily: typography.family.mono,
    fontSize: typography.size.title,
    fontWeight: typography.weight.bold,
    ...typography.tabular,
  },
  done: {
    color: colors.telemetry,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    marginTop: spacing.xs,
  },
});
