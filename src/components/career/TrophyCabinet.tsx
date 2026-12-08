import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { HudPanel } from '../HudPrimitives';
import { Icon } from '../Icon';
import { borders, careerTokens, colors, radii, shadows, spacing, typography } from '../../theme/tokens';
import type { Trophy } from './careerModel';
import { Flame } from './motion';

function Medal({ trophy }: { trophy: Trophy }) {
  const tone = trophy.earned ? careerTokens.colors.trophyEarned : careerTokens.colors.trophySilhouette;
  const size = careerTokens.sizes.trophyMedal / 2;
  return (
    <View
      style={[
        styles.medal,
        { borderColor: tone },
        trophy.earned ? styles.medalEarned : styles.medalOff,
      ]}
    >
      {trophy.icon === 'flame' ? (
        <Flame size={size} lit={trophy.earned} />
      ) : (
        <Icon name={trophy.icon} size={size} color={tone} />
      )}
    </View>
  );
}

export function TrophyCabinet({ trophies }: { trophies: readonly Trophy[] }) {
  const earned = trophies.filter((t) => t.earned).length;
  return (
    <HudPanel title="Trophy cabinet" testID="home-trophies" style={styles.panel}>
      <Text testID="home-trophy-count" style={styles.count}>{`${earned} of ${trophies.length} earned`}</Text>
      <View style={styles.grid}>
        {trophies.map((t) => (
          <View
            key={t.id}
            testID={`home-trophy-${t.id}`}
            accessibilityLabel={t.earned ? `${t.title}, earned` : `${t.title}, locked: ${t.requirement}`}
            style={[styles.tile, t.earned ? styles.tileEarned : styles.tileOff]}
          >
            <Medal trophy={t} />
            <Text style={[styles.title, !t.earned && styles.titleOff]}>{t.earned ? t.title : '???'}</Text>
            <Text style={[styles.req, t.earned && styles.reqEarned]}>{t.earned ? 'Earned' : t.requirement}</Text>
          </View>
        ))}
      </View>
    </HudPanel>
  );
}

const styles = StyleSheet.create({
  panel: { padding: spacing.lg, gap: spacing.md },
  count: { color: colors.textSecondary, fontSize: typography.size.body },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tile: {
    flexGrow: 1,
    flexBasis: careerTokens.sizes.trophyTile,
    minWidth: careerTokens.sizes.trophyTile,
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: borders.hairline,
  },
  tileEarned: { borderColor: colors.accentBorder, backgroundColor: colors.accentWash },
  tileOff: { borderColor: colors.border, backgroundColor: colors.surface },
  medal: {
    width: careerTokens.sizes.trophyMedal,
    height: careerTokens.sizes.trophyMedal,
    borderRadius: radii.pill,
    borderWidth: borders.thick,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  medalEarned: { backgroundColor: colors.surfaceHigh, boxShadow: shadows.glowAccentSoft },
  medalOff: { backgroundColor: colors.surface, opacity: careerTokens.opacity.silhouette },
  title: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.bodyLg,
    fontWeight: typography.weight.bold,
    textAlign: 'center',
  },
  titleOff: { color: colors.textMuted },
  req: { color: colors.textSecondary, fontSize: typography.size.caption, textAlign: 'center' },
  reqEarned: { color: colors.accent, fontFamily: typography.family.mono, letterSpacing: typography.letterSpacing.wide },
});
