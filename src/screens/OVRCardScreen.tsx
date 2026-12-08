import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Circle, G } from 'react-native-svg';
import {
  HudButton,
  HudPanel,
  NavBackButton,
  ScreenFrame,
  SectionLabel,
  StatBar,
} from '../components';
import { GradientFill } from '../components/GradientFill';
import { Icon } from '../components/Icon';
import { Avatar, Pill, Reveal, useIsWide } from '../components/HudPrimitives';
import { PostDrillCelebration } from '../components/feed/PostDrillCelebration';
import { isFreshResult } from '../components/feed/feedCopy';
import { useNavigation } from '../navigation/NavigationContext';
import { createDebriefVoice } from '../services/audio/debriefVoice';
import { useAppState } from '../state/AppStateContext';
import { ATTRIBUTE_KEYS, ATTRIBUTE_LABELS, type CoachPersona } from '../types/contracts';
import {
  borders,
  colors,
  gradients,
  motion,
  radii,
  shadows,
  sizes,
  spacing,
  typography,
} from '../theme/tokens';

const PERCENT = 100;
const FRAME_MS = 16;
const CUBIC = 3;

const COACH_NAME: Record<CoachPersona, string> = {
  captain: 'Captain',
  drill_sergeant: 'Drill Sergeant',
  hype: 'Hype',
};

const ATTRIBUTE_NAME: Record<(typeof ATTRIBUTE_KEYS)[number], string> = {
  pace: 'Pace',
  agility: 'Agility',
  ballControl: 'Ball control',
  balance: 'Balance',
  rhythm: 'Rhythm',
  endurance: 'Endurance',
};

/** Eased 0 -> target over `motion.duration.ovrCount`. Reduced motion jumps straight to the target. */
function useCountUp(target: number, reduced: boolean): number {
  const [value, setValue] = useState(reduced ? target : 0);
  useEffect(() => {
    if (reduced) {
      setValue(target);
      return undefined;
    }
    const start = Date.now();
    const id = setInterval(() => {
      const t = Math.min(1, (Date.now() - start) / motion.duration.ovrCount);
      setValue(target * (1 - Math.pow(1 - t, CUBIC)));
      if (t >= 1) clearInterval(id);
    }, FRAME_MS);
    return () => clearInterval(id);
  }, [target, reduced]);
  return value;
}

const RING = sizes.ovrRing;
const STROKE = sizes.ovrRingStroke;
const RADIUS = (RING - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const QUARTER_TURN = -90;

/**
 * The reveal: a progress ring and a big OVR number that counts up.
 * `ovr-value` always holds the final value (what assistive tech and tests read); the ticker drawn over it is
 * decorative and hidden from accessibility.
 */
function OvrDial({ value, band, position }: { value: number; band: string; position: string }) {
  const reduced = useReducedMotion();
  const shown = useCountUp(value, reduced);
  const done = shown >= value;
  const frac = Math.max(0, Math.min(1, shown / PERCENT));
  const centre = RING / 2;
  return (
    <View style={styles.dialWrap}>
      <View style={styles.dialGlow} />
      <Svg width={RING} height={RING} style={styles.dialSvg}>
        <Circle
          cx={centre}
          cy={centre}
          r={RADIUS}
          stroke={colors.border}
          strokeWidth={STROKE}
          fill="none"
        />
        <G rotation={QUARTER_TURN} origin={`${centre}, ${centre}`}>
          <Circle
            cx={centre}
            cy={centre}
            r={RADIUS}
            stroke={colors.accent}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={`${CIRCUMFERENCE * frac} ${CIRCUMFERENCE}`}
            fill="none"
          />
        </G>
      </Svg>
      <View style={styles.dialCentre} pointerEvents="none">
        <SectionLabel text="Overall" tone="muted" />
        <View style={styles.numberStack}>
          <Text
            testID="ovr-value"
            style={[styles.hero, !done && styles.hidden]}
            accessibilityLabel={`Overall rating ${value.toFixed(1)}`}
          >
            {value.toFixed(1)}
          </Text>
          {done ? null : (
            <Text
              style={[styles.hero, styles.ticker]}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {shown.toFixed(1)}
            </Text>
          )}
        </View>
        <Text testID="ovr-band" style={styles.band}>
          {band.toUpperCase()}
        </Text>
      </View>
      <View style={styles.positionTag}>
        <Text testID="ovr-position" style={styles.position}>
          {position}
        </Text>
      </View>
    </View>
  );
}

export function OVRCardScreen() {
  const { ovr, badges, archetypes, debrief, persona, results, now } = useAppState();
  const nav = useNavigation();
  const wide = useIsWide();
  const voice = useMemo(() => createDebriefVoice(), []);

  // Post-drill celebration: only for a result that just finished, once per mount, until "Continue".
  const latest = results.length > 0 ? results[results.length - 1] : undefined;
  // Latched on first sight of a fresh result so the 15-minute window expiring mid-view cannot collapse it.
  const celebratedId = useRef<string | null>(null);
  if (latest && celebratedId.current === null && isFreshResult(latest, now())) {
    celebratedId.current = latest.id;
  }
  const [celebrationDone, setCelebrationDone] = useState<string | null>(null);
  const celebrating = Boolean(latest && celebratedId.current === latest.id && celebrationDone !== latest.id);

  // Coach voice: speak once when a debrief is on the card; always stop on leave.
  useEffect(() => {
    if (debrief) voice.play(debrief, persona);
  }, [debrief, persona, voice]);
  useEffect(() => () => voice.stop(), [voice]);

  if (!ovr) {
    return (
      <ScreenFrame
        testID="screen-ovr"
        kicker="Player card"
        title="Your card is waiting"
        maxWidth="narrow"
      >
        <NavBackButton />
        <HudPanel accent>
          <View style={styles.emptyIcon}>
            <Icon name="card" size={sizes.iconLg} color={colors.accent} />
          </View>
          <Text testID="ovr-empty" style={styles.body}>
            Finish a drill in the Combine to generate your overall rating.
          </Text>
          <Text style={styles.muted}>
            Two minutes of footwork unlocks your rating, badges and playing style.
          </Text>
          <HudButton
            testID="ovr-to-combine"
            label="Go to combine"
            icon="train"
            onPress={() => (nav.reset ? nav.reset('Combine') : nav.navigate('Combine'))}
          />
        </HudPanel>
      </ScreenFrame>
    );
  }

  const best = ATTRIBUTE_KEYS.reduce(
    (a, b) => (ovr.attributes[b] > ovr.attributes[a] ? b : a),
    ATTRIBUTE_KEYS[0]!,
  );

  const card = (
    <HudPanel accent glow style={styles.card}>
      <View style={styles.cardGlow} pointerEvents="none">
        <GradientFill stops={gradients.glowLime} radial anchor="top" />
      </View>
      <View style={styles.cardHead}>
        <Text style={styles.brand}>PITCHIQ</Text>
        <Pill label="Combine rating" tone="telemetry" icon="target" />
      </View>
      <OvrDial value={ovr.ovr} band={ovr.band} position={ovr.position} />
      <View style={styles.bestRow}>
        <Icon name="trophy" size={sizes.iconSm} color={colors.crownGold} />
        <Text
          style={styles.bestText}
        >{`Strongest: ${ATTRIBUTE_NAME[best]} ${Math.round(ovr.attributes[best])}`}</Text>
      </View>
      {badges.length > 0 ? (
        <View style={styles.badgeRow}>
          {badges.map((b) => (
            <View
              key={b.id}
              testID={`badge-${b.id}`}
              style={styles.badge}
              accessibilityLabel={`${b.label}: ${b.description}`}
            >
              <Text style={styles.badgeLabel}>{b.label.toUpperCase()}</Text>
              <Text style={styles.badgeDesc}>{b.description}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </HudPanel>
  );

  const details = (
    <>
      <Reveal index={1}>
        <HudPanel title="Attributes">
          {ATTRIBUTE_KEYS.map((key) => (
            <StatBar
              key={key}
              testID={`attr-${key}`}
              label={ATTRIBUTE_LABELS[key]}
              value={ovr.attributes[key]}
            />
          ))}
        </HudPanel>
      </Reveal>

      <Reveal index={2}>
        <HudPanel title="Playing style match">
          {archetypes.map((m, i) => (
            <View
              key={m.archetype.id}
              testID={`archetype-${i}`}
              style={[styles.archRow, i === 0 && styles.archRowTop]}
            >
              <View style={styles.archText}>
                {i === 0 ? <Pill label="Best match" tone="accent" icon="check" /> : null}
                <Text style={i === 0 ? styles.archTop : styles.archName}>{m.archetype.name}</Text>
                <Text style={styles.archTag}>{m.archetype.tagline}</Text>
              </View>
              <Text style={i === 0 ? styles.archPctTop : styles.archPct}>
                {Math.max(0, Math.round(m.similarity * PERCENT))}%
              </Text>
            </View>
          ))}
        </HudPanel>
      </Reveal>

      <Reveal index={3}>
        <HudPanel title="Coach debrief" tone="telemetry">
          <View style={styles.coachHead}>
            <Avatar name={COACH_NAME[persona]} tone="telemetry" size={sizes.avatarLg} />
            <View style={styles.coachWho}>
              <Text style={styles.coachName}>{`Coach ${COACH_NAME[persona]}`}</Text>
              <SectionLabel text="Post-session read" tone="telemetry" />
            </View>
          </View>
          <View style={styles.quote}>
            <View style={styles.quoteRail} />
            <Text testID="debrief-text" style={styles.quoteText}>
              {debrief ? debrief.text : 'Coach is reviewing your session…'}
            </Text>
          </View>
          {debrief ? <SectionLabel text={`Source · ${debrief.source}`} /> : null}
          {debrief ? (
            <View style={styles.replay}>
              <HudButton
                testID="debrief-replay"
                label="Replay coach"
                variant="secondary"
                icon="replay"
                onPress={() => {
                  voice.play(debrief, persona);
                }}
              />
            </View>
          ) : null}
        </HudPanel>
      </Reveal>

      <Reveal index={4}>
        <HudButton
          testID="ovr-frames"
          label="Gear up: PitchIQ Frames"
          variant="ghost"
          icon="gear"
          onPress={() => nav.navigate('Frames')}
        />
      </Reveal>
    </>
  );

  return (
    <ScreenFrame
      testID="screen-ovr"
      kicker="Player card"
      title="Your rating is in"
      footer={
        <View style={styles.footerRow}>
          <View style={styles.flex}>
            <HudButton
              testID="ovr-group"
              label="Squad"
              variant="secondary"
              icon="squad"
              onPress={() => nav.navigate('GroupSession')}
            />
          </View>
          <View style={styles.flex}>
            <HudButton
              testID="ovr-share"
              label="Share"
              icon="share"
              onPress={() => nav.navigate('HighlightShare')}
            />
          </View>
        </View>
      }
    >
      <NavBackButton />
      {celebrating && latest ? (
        <PostDrillCelebration
          latest={latest}
          results={results}
          now={now()}
          onContinue={() => setCelebrationDone(latest.id)}
        />
      ) : null}
      <View style={wide ? styles.rowWide : styles.stack}>
        <Reveal index={0} style={wide ? styles.leftCol : undefined}>
          {card}
        </Reveal>
        <View style={wide ? styles.rightCol : styles.stack}>{details}</View>
      </View>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  body: { color: colors.textPrimary, fontSize: typography.size.bodyLg },
  muted: { color: colors.textSecondary, fontSize: typography.size.body },
  flex: { flex: 1 },
  stack: { gap: spacing.lg },
  rowWide: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xl },
  leftCol: { width: sizes.heroCardMax },
  rightCol: { flex: 1, gap: spacing.lg },
  footerRow: { flexDirection: 'row', gap: spacing.md },
  emptyIcon: {
    width: sizes.avatarLg,
    height: sizes.avatarLg,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentWash,
    borderWidth: borders.hairline,
    borderColor: colors.accentBorder,
  },
  card: { gap: spacing.lg, padding: spacing.xl },
  cardGlow: { ...StyleSheet.absoluteFill, borderRadius: radii.lg, overflow: 'hidden' },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.lead,
    fontWeight: typography.weight.black,
    letterSpacing: typography.letterSpacing.hud,
  },
  dialWrap: {
    width: RING,
    height: RING,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialGlow: {
    position: 'absolute',
    width: RING - STROKE * 2,
    height: RING - STROKE * 2,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceRaised,
    boxShadow: shadows.glowAccent,
  },
  dialSvg: { position: 'absolute' },
  dialCentre: { alignItems: 'center', gap: spacing.xs },
  numberStack: { alignItems: 'center', justifyContent: 'center' },
  hero: {
    color: colors.accent,
    fontFamily: typography.family.display,
    fontSize: typography.size.hero,
    fontWeight: typography.weight.black,
    letterSpacing: typography.letterSpacing.tight,
    ...typography.tabular,
  },
  hidden: { opacity: 0 },
  ticker: { position: 'absolute', left: 0, right: 0, textAlign: 'center' },
  band: {
    color: colors.telemetry,
    fontFamily: typography.family.mono,
    fontSize: typography.size.bodyLg,
    letterSpacing: typography.letterSpacing.hud,
    fontWeight: typography.weight.bold,
  },
  positionTag: {
    position: 'absolute',
    bottom: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
  },
  position: {
    color: colors.textOnAccent,
    fontFamily: typography.family.display,
    fontSize: typography.size.bodyLg,
    fontWeight: typography.weight.black,
    letterSpacing: typography.letterSpacing.hud,
  },
  bestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  bestText: {
    color: colors.textSecondary,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
  },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  badge: {
    flexGrow: 1,
    flexBasis: sizes.telemetryMinWidth + sizes.avatarLg,
    borderWidth: borders.hairline,
    borderColor: colors.borderStrong,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceHigh,
    padding: spacing.md,
    gap: spacing.xxs,
  },
  badgeLabel: {
    color: colors.crownGold,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    letterSpacing: typography.letterSpacing.wide,
    fontWeight: typography.weight.bold,
  },
  badgeDesc: { color: colors.textSecondary, fontSize: typography.size.caption },
  archRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: borders.hairline,
    borderBottomColor: colors.border,
  },
  archRowTop: { paddingBottom: spacing.md },
  archText: { flex: 1, gap: spacing.xs },
  archTop: {
    color: colors.accent,
    fontFamily: typography.family.display,
    fontSize: typography.size.heading,
    fontWeight: typography.weight.black,
  },
  archName: {
    color: colors.textPrimary,
    fontSize: typography.size.bodyLg,
    fontWeight: typography.weight.medium,
  },
  archTag: { color: colors.textMuted, fontSize: typography.size.caption },
  archPct: {
    color: colors.telemetry,
    fontFamily: typography.family.mono,
    fontSize: typography.size.title,
    fontWeight: typography.weight.bold,
    ...typography.tabular,
  },
  archPctTop: {
    color: colors.accent,
    fontFamily: typography.family.display,
    fontSize: typography.size.display,
    fontWeight: typography.weight.black,
    ...typography.tabular,
  },
  coachHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  coachWho: { gap: spacing.xxs },
  coachName: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.title,
    fontWeight: typography.weight.black,
  },
  quote: { flexDirection: 'row', gap: spacing.md },
  quoteRail: {
    width: sizes.accentRail,
    borderRadius: radii.pill,
    backgroundColor: colors.telemetry,
  },
  quoteText: { flex: 1, color: colors.textPrimary, fontSize: typography.size.lead },
  replay: { alignSelf: 'flex-start' },
});
