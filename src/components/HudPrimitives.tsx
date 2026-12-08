import React, { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useShell } from '../navigation/ShellContext';
import {
  borders,
  colors,
  gradients,
  layout,
  motion,
  opacity,
  radii,
  shadows,
  sizes,
  spacing,
  typography,
} from '../theme/tokens';
import { GradientFill } from './GradientFill';
import { Icon, type IconName } from './Icon';

/* ───────────────────────── responsive + interaction helpers ───────────────────────── */

/** True on laptop-width windows (>= layout.wideBreakpoint): multi-column layouts start here. */
export function useIsWide(): boolean {
  const { width } = useWindowDimensions();
  return width >= layout.wideBreakpoint;
}

// Keyboard-modality tracking so the focus ring shows for Tab navigation but not after a mouse click (web only).
type DocLike = { addEventListener: (type: string, cb: (e: { key?: string }) => void, capture?: boolean) => void };
let keyboardMode = false;
const doc = (globalThis as { document?: DocLike }).document;
if (doc) {
  doc.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' || (e.key ?? '').startsWith('Arrow')) keyboardMode = true;
  }, true);
  doc.addEventListener('pointerdown', () => {
    keyboardMode = false;
  }, true);
}

/** Hover + keyboard-focus state for any Pressable. Spread `bind` on the Pressable. */
export function useInteractive() {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  return {
    hovered,
    focused,
    bind: {
      onHoverIn: () => setHovered(true),
      onHoverOut: () => setHovered(false),
      onFocus: () => setFocused(keyboardMode),
      onBlur: () => setFocused(false),
    },
  };
}

/** Visible keyboard focus ring (cyan outline) — spread into a style when `focused`. */
export const focusRingStyle = {
  outlineColor: colors.focusRing,
  outlineWidth: sizes.focusWidth,
  outlineOffset: sizes.focusOffset,
  outlineStyle: 'solid',
} as const;

/* ───────────────────────── Reveal (entrance motion) ───────────────────────── */

/** One staggered entrance: opacity + translateY. Skipped entirely with reduced motion. */
export function Reveal({
  children,
  index = 0,
  style,
}: {
  children: React.ReactNode;
  index?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const progress = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) {
      progress.value = 1;
      return;
    }
    progress.value = withDelay(index * motion.stagger, withTiming(1, { duration: motion.duration.reveal }));
  }, [index, progress, reduced]);
  const animated = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ translateY: (1 - progress.value) * spacing.xl }],
  }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

/** Row on laptop (>= 900), column on phones. Children should use `flex: 1` or `flexBasis`. */
export function Columns({
  children,
  style,
  testID,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const wide = useIsWide();
  return (
    <View testID={testID} style={[wide ? styles.columnsWide : styles.columnsNarrow, style]}>
      {children}
    </View>
  );
}

/* ───────────────────────── Avatar / Pill ───────────────────────── */

export function Avatar({
  name,
  size = sizes.avatar,
  tone = 'telemetry',
  testID,
}: {
  name: string;
  size?: number;
  tone?: 'telemetry' | 'accent' | 'muted';
  testID?: string;
}) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join('');
  const ring = tone === 'accent' ? colors.accentBorder : tone === 'muted' ? colors.borderStrong : colors.telemetryBorder;
  return (
    <View
      testID={testID}
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, borderColor: ring }]}
    >
      <Text style={[styles.avatarText, { fontSize: size * 0.38 }]}>{initials || '?'}</Text>
    </View>
  );
}

export function Pill({
  label,
  tone = 'muted',
  icon,
  testID,
}: {
  label: string;
  tone?: 'muted' | 'accent' | 'telemetry';
  icon?: IconName;
  testID?: string;
}) {
  const fg = tone === 'accent' ? colors.accent : tone === 'telemetry' ? colors.telemetry : colors.textSecondary;
  const border = tone === 'accent' ? colors.accentBorder : tone === 'telemetry' ? colors.telemetryBorder : colors.borderStrong;
  return (
    <View testID={testID} style={[styles.pill, { borderColor: border }]}>
      {icon ? <Icon name={icon} size={sizes.iconSm} color={fg} /> : null}
      <Text style={[styles.pillText, { color: fg }]}>{label}</Text>
    </View>
  );
}

/* ───────────────────────── ScreenFrame ───────────────────────── */

export function ScreenFrame({
  testID,
  kicker,
  title,
  children,
  footer,
  scroll = true,
  maxWidth = 'wide',
}: {
  testID: string;
  kicker?: string;
  title?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  scroll?: boolean;
  /** 'wide' = laptop shell (1100), 'narrow' = single focused column (640). Both centre on large screens. */
  maxWidth?: 'wide' | 'narrow';
}) {
  const wide = useIsWide();
  const { bottomChrome } = useShell();
  const capStyle = { maxWidth: maxWidth === 'wide' ? layout.contentMax : layout.contentNarrow };
  const body = (
    <View style={[styles.content, capStyle, wide && styles.contentWide]}>
      {(kicker || title) && (
        <View style={styles.header}>
          {kicker ? <SectionLabel text={kicker} tone="telemetry" /> : null}
          {title ? (
            <Text accessibilityRole="header" style={[styles.title, wide && styles.titleWide]}>
              {title}
            </Text>
          ) : null}
        </View>
      )}
      {children}
    </View>
  );
  return (
    <SafeAreaView
      testID={testID}
      style={styles.screen}
      edges={bottomChrome ? ['top'] : ['top', 'bottom']}
    >
      <GradientFill stops={gradients.glowLime} radial anchor="top" style={styles.pageGlow} />
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.scrollBody}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {body}
        </ScrollView>
      ) : (
        <View style={styles.staticBody}>{body}</View>
      )}
      {footer ? (
        <View style={styles.footer}>
          <View style={[styles.footerInner, capStyle]}>{footer}</View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

/* ───────────────────────── SectionLabel ───────────────────────── */

type Tone = 'muted' | 'telemetry' | 'accent' | 'warning' | 'danger';
const toneColor: Record<Tone, string> = {
  muted: colors.textMuted,
  telemetry: colors.telemetry,
  accent: colors.accent,
  warning: colors.warning,
  danger: colors.danger,
};

export function SectionLabel({ text, tone = 'muted', testID }: { text: string; tone?: Tone; testID?: string }) {
  return (
    <Text testID={testID} style={[styles.label, { color: toneColor[tone] }]}>
      {text.toUpperCase()}
    </Text>
  );
}

/* ───────────────────────── HudPanel ───────────────────────── */

export function HudPanel({
  title,
  children,
  style,
  testID,
  accent = false,
  glow = false,
  tone,
}: {
  title?: string;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  accent?: boolean;
  /** Adds the lime glow (hero cards only). */
  glow?: boolean;
  /** Surface tint: defaults to lime when `accent`, otherwise neutral Carbon. */
  tone?: 'neutral' | 'accent' | 'telemetry';
}) {
  const resolved = tone ?? (accent ? 'accent' : 'neutral');
  const bracket = resolved === 'telemetry' ? colors.telemetry : colors.accent;
  const border =
    resolved === 'accent' ? colors.accentBorder : resolved === 'telemetry' ? colors.telemetryBorder : colors.border;
  const fill =
    resolved === 'accent' ? gradients.cardAccent : resolved === 'telemetry' ? gradients.cardTelemetry : gradients.card;
  return (
    <View
      testID={testID}
      style={[styles.panel, { borderColor: border }, glow ? styles.panelGlow : styles.panelShadow, style]}
    >
      <View style={styles.panelClip}>
        <GradientFill stops={fill} />
        <View style={styles.panelEdge} />
      </View>
      {accent ? (
        <>
          <View style={[styles.corner, styles.cornerTL, { borderColor: bracket }]} />
          <View style={[styles.corner, styles.cornerBR, { borderColor: bracket }]} />
        </>
      ) : null}
      {title ? (
        <View style={styles.panelTitle}>
          <View style={[styles.panelRail, { backgroundColor: bracket }]} />
          <SectionLabel text={title} />
        </View>
      ) : null}
      {children}
    </View>
  );
}

/* ───────────────────────── HudButton ───────────────────────── */

type ButtonVariant = 'primary' | 'secondary' | 'ghost';

export function HudButton({
  label,
  onPress,
  testID,
  variant = 'primary',
  disabled = false,
  icon,
}: {
  label: string;
  onPress: () => void;
  testID: string;
  variant?: ButtonVariant;
  disabled?: boolean;
  /** Optional leading glyph. */
  icon?: IconName;
}) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const { hovered, focused, bind } = useInteractive();
  const live = hovered && !disabled;
  const fg = variant === 'primary' ? colors.textOnAccent : colors.textPrimary;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled ? true : undefined}
      onPress={disabled ? undefined : onPress}
      onPressIn={() => {
        if (reduced) return;
        scale.value = withSpring(motion.pressScale, motion.spring);
      }}
      onPressOut={() => {
        if (reduced) return;
        scale.value = withSpring(1, motion.spring);
      }}
      {...bind}
    >
      <Animated.View
        style={[
          styles.button,
          variant === 'primary' && styles.buttonPrimary,
          variant === 'primary' && !disabled && (live ? styles.glowStrong : styles.glowSoft),
          variant === 'secondary' && styles.buttonSecondary,
          variant === 'secondary' && live && styles.buttonSecondaryHover,
          variant === 'ghost' && styles.buttonGhost,
          variant === 'ghost' && live && styles.buttonGhostHover,
          focused && focusRingStyle,
          disabled && styles.disabled,
          animated,
        ]}
      >
        {variant === 'primary' ? (
          <View style={styles.buttonClip}>
            <GradientFill stops={live ? [colors.accentPressed, colors.accentPressed] : gradients.cta} />
          </View>
        ) : null}
        {icon ? <Icon name={icon} size={sizes.iconSm + spacing.xs} color={fg} /> : null}
        <Text style={[styles.buttonText, { color: fg }]}>{label.toUpperCase()}</Text>
      </Animated.View>
    </Pressable>
  );
}

/* ───────────────────────── HudToggle ───────────────────────── */

export function HudToggle({
  label,
  value,
  onChange,
  testID,
}: {
  label: string;
  value: boolean;
  onChange: (next: boolean) => void;
  testID: string;
}) {
  const reduced = useReducedMotion();
  const knob = useSharedValue(value ? 1 : 0);
  const { hovered, focused, bind } = useInteractive();
  useEffect(() => {
    knob.value = reduced ? (value ? 1 : 0) : withTiming(value ? 1 : 0, { duration: motion.duration.fast });
  }, [value, knob, reduced]);
  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: knob.value * (sizes.toggleWidth - sizes.toggleKnob - spacing.xs) }],
  }));
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={[styles.toggleRow, focused && focusRingStyle]}
      {...bind}
    >
      <Text style={styles.toggleLabel}>{label.toUpperCase()}</Text>
      <View style={[styles.toggleTrack, hovered && styles.toggleTrackHover, value && styles.toggleTrackOn]}>
        <Animated.View style={[styles.toggleKnob, value && styles.toggleKnobOn, knobStyle]} />
      </View>
    </Pressable>
  );
}

/* ───────────────────────── OptionChip ───────────────────────── */

export function OptionChip({
  label,
  sublabel,
  selected,
  onPress,
  testID,
  disabled = false,
}: {
  label: string;
  sublabel?: string;
  selected: boolean;
  onPress: () => void;
  testID: string;
  disabled?: boolean;
}) {
  const { hovered, focused, bind } = useInteractive();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={disabled ? { selected, disabled } : { selected }}
      disabled={disabled ? true : undefined}
      onPress={onPress}
      style={[
        styles.chip,
        hovered && !disabled && !selected && styles.chipHover,
        selected && styles.chipSelected,
        focused && focusRingStyle,
        disabled && styles.chipDisabled,
      ]}
      {...bind}
    >
      <View style={styles.chipText}>
        <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>{label}</Text>
        {sublabel ? <Text style={styles.chipSub}>{sublabel}</Text> : null}
      </View>
      {selected ? <Icon name="check" size={sizes.iconSm + spacing.xs} color={colors.accent} /> : null}
    </Pressable>
  );
}

/* ───────────────────────── TelemetryReadout ───────────────────────── */

export function TelemetryReadout({
  label,
  value,
  unit,
  tone = 'telemetry',
  testID,
  large = false,
}: {
  label: string;
  value: string;
  unit?: string;
  tone?: Tone;
  testID?: string;
  large?: boolean;
}) {
  return (
    <View style={styles.readout}>
      <SectionLabel text={label} />
      <View style={styles.readoutValueRow}>
        <Text
          testID={testID}
          style={[styles.readoutValue, large && styles.readoutValueLarge, { color: toneColor[tone] }]}
        >
          {value}
        </Text>
        {unit ? <Text style={styles.readoutUnit}>{unit}</Text> : null}
      </View>
    </View>
  );
}

/* ───────────────────────── StatBar ───────────────────────── */

export function StatBar({ label, value, testID }: { label: string; value: number; testID?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  const reduced = useReducedMotion();
  const fill = useSharedValue(0);
  useEffect(() => {
    fill.value = reduced ? pct : withTiming(pct, { duration: motion.duration.slow });
  }, [pct, fill, reduced]);
  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value}%` }));
  return (
    <View testID={testID} style={styles.statRow}>
      <Text style={styles.statLabel}>{label}</Text>
      <View style={styles.statTrack}>
        <Animated.View style={[styles.statFill, pct >= 80 && styles.statFillHigh, fillStyle]} />
      </View>
      <Text style={styles.statValue}>{Math.round(value)}</Text>
    </View>
  );
}

/* ───────────────────────── styles ───────────────────────── */

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  pageGlow: { height: sizes.ovrRing * 2 },
  scrollBody: { padding: spacing.gutter, paddingBottom: spacing.xxxl, flexGrow: 1 },
  staticBody: { flex: 1, padding: spacing.gutter },
  content: { width: '100%', alignSelf: 'center', gap: spacing.lg },
  contentWide: { gap: spacing.xl, paddingVertical: spacing.lg },
  footer: {
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.md,
    borderTopWidth: borders.hairline,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  footerInner: { width: '100%', alignSelf: 'center', gap: spacing.sm },
  header: { gap: spacing.xs },
  title: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.headline,
    fontWeight: typography.weight.black,
    letterSpacing: typography.letterSpacing.tight,
  },
  titleWide: { fontSize: typography.size.h1, letterSpacing: typography.letterSpacing.display },
  label: {
    fontFamily: typography.family.mono,
    fontSize: typography.size.micro,
    letterSpacing: typography.letterSpacing.hud,
    fontWeight: typography.weight.medium,
  },
  columnsWide: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xl },
  columnsNarrow: { flexDirection: 'column', gap: spacing.lg },
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: borders.thick,
    backgroundColor: colors.surfaceHigh,
  },
  avatarText: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontWeight: typography.weight.black,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: borders.hairline,
    backgroundColor: colors.surface,
  },
  pillText: {
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    fontWeight: typography.weight.medium,
    letterSpacing: typography.letterSpacing.wide,
  },
  panel: {
    backgroundColor: colors.surfaceRaised,
    borderWidth: borders.hairline,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  panelShadow: { boxShadow: shadows.card },
  panelGlow: { boxShadow: shadows.glowAccentSoft },
  panelClip: { ...StyleSheet.absoluteFill, borderRadius: radii.lg, overflow: 'hidden' },
  panelEdge: {
    position: 'absolute',
    top: 0,
    left: spacing.lg,
    right: spacing.lg,
    height: borders.hairline,
    backgroundColor: colors.edgeLight,
  },
  panelTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xxs },
  panelRail: { width: sizes.accentRail, height: spacing.md, borderRadius: radii.pill },
  corner: { position: 'absolute', width: sizes.hudCorner, height: sizes.hudCorner },
  cornerTL: {
    top: -borders.hairline,
    left: -borders.hairline,
    borderTopWidth: borders.thick,
    borderLeftWidth: borders.thick,
    borderTopLeftRadius: radii.lg,
  },
  cornerBR: {
    bottom: -borders.hairline,
    right: -borders.hairline,
    borderBottomWidth: borders.thick,
    borderRightWidth: borders.thick,
    borderBottomRightRadius: radii.lg,
  },
  button: {
    minHeight: sizes.buttonHeight,
    borderRadius: radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
  },
  buttonClip: { ...StyleSheet.absoluteFill, borderRadius: radii.md, overflow: 'hidden' },
  buttonPrimary: { backgroundColor: colors.accent },
  glowSoft: { boxShadow: shadows.glowAccentSoft },
  glowStrong: { boxShadow: shadows.glowAccent },
  buttonSecondary: {
    backgroundColor: colors.surfaceHigh,
    borderWidth: borders.hairline,
    borderColor: colors.borderStrong,
  },
  buttonSecondaryHover: { borderColor: colors.accentBorder, backgroundColor: colors.border },
  buttonGhost: { backgroundColor: colors.transparent },
  buttonGhostHover: { backgroundColor: colors.accentWash },
  buttonText: {
    fontFamily: typography.family.display,
    fontSize: typography.size.bodyLg,
    fontWeight: typography.weight.black,
    letterSpacing: typography.letterSpacing.hud,
  },
  disabled: { opacity: opacity.disabled },
  toggleRow: {
    minHeight: sizes.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderRadius: radii.md,
  },
  toggleLabel: {
    color: colors.textPrimary,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    letterSpacing: typography.letterSpacing.wide,
    flexShrink: 1,
  },
  toggleTrack: {
    width: sizes.toggleWidth,
    height: sizes.toggleHeight,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceHigh,
    borderWidth: borders.hairline,
    borderColor: colors.borderStrong,
    justifyContent: 'center',
    paddingHorizontal: spacing.xxs,
  },
  toggleTrackHover: { borderColor: colors.textMuted },
  toggleTrackOn: { backgroundColor: colors.accentDim, borderColor: colors.accent },
  toggleKnob: {
    width: sizes.toggleKnob,
    height: sizes.toggleKnob,
    borderRadius: radii.pill,
    backgroundColor: colors.textMuted,
  },
  toggleKnobOn: { backgroundColor: colors.accent },
  chip: {
    minHeight: sizes.touchTarget,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radii.md,
    borderWidth: borders.hairline,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceHigh,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  chipHover: { borderColor: colors.accentBorder, backgroundColor: colors.border },
  chipSelected: { borderColor: colors.accent, backgroundColor: colors.accentDim },
  chipDisabled: { opacity: opacity.disabled },
  chipText: { flexShrink: 1, gap: spacing.xxs },
  chipLabel: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.bodyLg,
    fontWeight: typography.weight.black,
    letterSpacing: typography.letterSpacing.wide,
  },
  chipLabelSelected: { color: colors.accent },
  chipSub: { color: colors.textSecondary, fontSize: typography.size.caption },
  readout: { minWidth: sizes.telemetryMinWidth, gap: spacing.xxs },
  readoutValueRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  readoutValue: {
    fontFamily: typography.family.mono,
    fontSize: typography.size.headline,
    fontWeight: typography.weight.bold,
    ...typography.tabular,
  },
  readoutValueLarge: { fontSize: typography.size.display, fontWeight: typography.weight.black },
  readoutUnit: {
    color: colors.textMuted,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
  },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  statLabel: {
    width: sizes.avatar,
    color: colors.textSecondary,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    fontWeight: typography.weight.bold,
    letterSpacing: typography.letterSpacing.wide,
  },
  statTrack: {
    flex: 1,
    height: sizes.statBarHeight,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceHigh,
    overflow: 'hidden',
  },
  statFill: { height: '100%', backgroundColor: colors.telemetry, borderRadius: radii.pill },
  statFillHigh: { backgroundColor: colors.accent },
  statValue: {
    width: sizes.avatar,
    textAlign: 'right',
    color: colors.textPrimary,
    fontFamily: typography.family.mono,
    fontSize: typography.size.body,
    fontWeight: typography.weight.bold,
    ...typography.tabular,
  },
});
