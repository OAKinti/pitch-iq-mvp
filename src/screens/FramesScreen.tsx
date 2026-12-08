import React, { useCallback, useState } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { HudButton, HudPanel, NavBackButton, ScreenFrame, SectionLabel } from '../components';
import { FrameViewer3D } from '../components/FrameViewer3D';
import { borders, colors, radii, sizes, spacing, typography } from '../theme/tokens';

export const FRAMES_WAITLIST_KEY = 'pitchiq.framesWaitlist';

interface FrameVariant {
  name: string;
  rim: string;
  base: 5 | 6;
  pod: 'none' | 'temple' | 'strap';
  image: ImageSourcePropType;
}

/* Source of truth: hardware/glasses/VARIANTS.md. Rondo-Soft (Rev-0.2, the printed demo frame) is the
   default first card; the Rev-0.1 range follows. */
const VARIANTS: readonly FrameVariant[] = [
  { name: 'Rondo-Soft', rim: 'Full thin rim', base: 5, pod: 'none', image: require('../../assets/frames/rondo-soft.png') },
  { name: 'Strike', rim: 'Rimless', base: 6, pod: 'none', image: require('../../assets/frames/strike.png') },
  { name: 'Captain', rim: 'Full thin rim', base: 6, pod: 'temple', image: require('../../assets/frames/captain.png') },
  { name: 'Engine', rim: 'Half rim', base: 6, pod: 'strap', image: require('../../assets/frames/engine.png') },
  { name: 'Pivot', rim: 'Rimless', base: 5, pod: 'none', image: require('../../assets/frames/pivot.png') },
  { name: 'Volley', rim: 'Half rim', base: 5, pod: 'temple', image: require('../../assets/frames/volley.png') },
  { name: 'Nutmeg', rim: 'Rimless', base: 6, pod: 'none', image: require('../../assets/frames/nutmeg.png') },
  { name: 'Overlap', rim: 'Full thin rim', base: 5, pod: 'strap', image: require('../../assets/frames/overlap.png') },
  { name: 'Libero', rim: 'Half rim', base: 6, pod: 'none', image: require('../../assets/frames/libero.png') },
  { name: 'Rondo', rim: 'Full thin rim', base: 6, pod: 'none', image: require('../../assets/frames/rondo.png') },
  { name: 'Panenka', rim: 'Rimless', base: 5, pod: 'strap', image: require('../../assets/frames/panenka.png') },
  { name: 'Tiki', rim: 'Half rim', base: 6, pod: 'temple', image: require('../../assets/frames/tiki.png') },
  { name: 'Gaffer', rim: 'Full thin rim', base: 6, pod: 'none', image: require('../../assets/frames/gaffer.png') },
];

const POD_LABEL: Record<FrameVariant['pod'], string> = {
  none: 'no pod',
  temple: 'temple pod',
  strap: 'strap pod',
};

export function characterLine(v: FrameVariant): string {
  return `${v.rim} · ${v.base}-base · ${POD_LABEL[v.pod]}`;
}

const PRODUCT_NAME = 'FieldVZN Shield';
export const DISPLAY_DISCLAIMER = 'Unvalidated display prototype — not eye protection';
const SPEC_CHIPS = ['106° side view', 'Hinged arms', 'Strap-back band', 'Rev 0.5 display prototype'] as const;
const WIDE_BREAKPOINT = 900;
const MAX_CONTENT_WIDTH = 1100;

export function FramesScreen() {
  const { width } = useWindowDimensions();
  // ScreenFrame pads the scroll body by the gutter, then caps the content at layout.contentMax.
  const contentWidth = Math.min(width - spacing.gutter * 2, MAX_CONTENT_WIDTH);
  const pageWidth = width >= WIDE_BREAKPOINT ? (contentWidth - spacing.xl) / 2 : contentWidth;
  // Explicit height: on web the image's own pixel height otherwise beats aspectRatio and the card balloons.
  const heroHeight = ((pageWidth - spacing.lg * 2) * 3) / 4;
  const [index, setIndex] = useState(0);
  const [joined, setJoined] = useState<string | null>(null);

  const onSettle = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const next = Math.round(e.nativeEvent.contentOffset.x / pageWidth);
      setIndex(Math.max(0, Math.min(VARIANTS.length - 1, next)));
      setJoined(null);
    },
    [pageWidth],
  );

  const selected = VARIANTS[index] ?? VARIANTS[0]!;

  const joinWaitlist = useCallback(async () => {
    const entry = { variant: selected.name, at: new Date().toISOString() };
    try {
      await AsyncStorage.setItem(FRAMES_WAITLIST_KEY, JSON.stringify(entry));
    } catch {
      // Local-only intent; a storage failure must not block the confirmation.
    }
    setJoined(selected.name);
  }, [selected]);

  const wide = width >= WIDE_BREAKPOINT;

  return (
    <ScreenFrame testID="screen-frames" kicker="Gear up" title="PitchIQ Frames">
      <NavBackButton />

      <View style={[styles.layout, wide && styles.layoutWide]}>
        <View style={[styles.col, wide && styles.colWide]}>
          <FrameViewer3D fallbackImage={VARIANTS[0]!.image} label={PRODUCT_NAME} testID="frame-viewer" />
        </View>

        <View style={[styles.col, wide && styles.colWide]}>
          <View style={styles.heading}>
            <Text testID="frames-product-name" style={styles.product}>
              {PRODUCT_NAME}
            </Text>
            <Text testID="frames-pitch" style={styles.pitch}>
              Sport-fit eyewear with a smart-ready strap, built around how you play.
            </Text>
            <View style={styles.specs}>
              {SPEC_CHIPS.map((s) => (
                <View key={s} style={styles.spec}>
                  <Text style={styles.specText}>{s}</Text>
                </View>
              ))}
            </View>
            <Text style={styles.disclaimer}>{DISPLAY_DISCLAIMER}</Text>
          </View>

          <View>
        <ScrollView
          testID="frames-gallery"
          style={styles.gallery}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onSettle}
          scrollEventThrottle={16}
        >
          {VARIANTS.map((v) => (
            <View key={v.name} testID={`frame-card-${v.name.toLowerCase()}`} style={[styles.card, { width: pageWidth }]}>
              <Image source={v.image} style={[styles.hero, { height: heroHeight }]} resizeMode="contain" accessibilityLabel={`${v.name} frame`} />
              <Text style={styles.name}>{v.name}</Text>
              <Text style={styles.character}>{characterLine(v)}</Text>
              {v.pod !== 'none' ? <SectionLabel text="Smart-ready" tone="telemetry" /> : null}
            </View>
          ))}
        </ScrollView>
        <View testID="frames-indicator" style={styles.dots} accessibilityLabel={`Frame ${index + 1} of ${VARIANTS.length}`}>
          {VARIANTS.map((v, i) => (
            <View key={v.name} style={[styles.dot, i === index && styles.dotActive]} />
          ))}
        </View>
      </View>
        </View>
      </View>

      <HudPanel title="Rx insert">
        <Text style={styles.body}>Your prescription clips in behind the shield.</Text>
      </HudPanel>
      <HudPanel title="Strap fit">
        <Text style={styles.body}>Stays on through sprints and headers.</Text>
      </HudPanel>
      <HudPanel title="Sensor pod — Concept preview" accent>
        <Text style={styles.body}>Header count + impact metrics.</Text>
        <SectionLabel text="Coming 2027 · not live yet" tone="warning" />
      </HudPanel>

      {joined ? (
        <HudPanel accent>
          <Text testID="frames-waitlist-done" style={styles.done}>
            {`You're on the list — ${joined}`}
          </Text>
        </HudPanel>
      ) : (
        <HudButton testID="frames-waitlist" label="Join the waitlist" onPress={joinWaitlist} />
      )}

      <Text testID="frames-footnote" style={styles.footnote}>
        Concept prototype. Not certified eye protection.
      </Text>
      <Text testID="frames-disclaimer" style={styles.footnote}>
        {DISPLAY_DISCLAIMER}
      </Text>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  layout: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center', gap: spacing.xl },
  layoutWide: { flexDirection: 'row', alignItems: 'flex-start' },
  col: { gap: spacing.lg },
  gallery: { flexGrow: 0 },
  colWide: { flex: 1 },
  heading: { gap: spacing.sm },
  product: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.display,
    fontWeight: typography.weight.black,
    letterSpacing: typography.letterSpacing.tight,
  },
  pitch: { color: colors.textSecondary, fontSize: typography.size.bodyLg, lineHeight: typography.size.title },
  specs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  spec: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.pill,
    borderWidth: borders.hairline,
    borderColor: colors.telemetryDim,
    backgroundColor: colors.surfaceRaised,
  },
  specText: {
    color: colors.telemetry,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    letterSpacing: typography.letterSpacing.wide,
  },
  disclaimer: {
    color: colors.warning,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    letterSpacing: typography.letterSpacing.wide,
  },
  card: {
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceRaised,
    borderWidth: borders.hairline,
    borderColor: colors.border,
    borderRadius: radii.sm,
    padding: spacing.lg,
  },
  hero: { width: '100%', aspectRatio: 4 / 3 },
  name: {
    color: colors.textPrimary,
    fontFamily: typography.family.display,
    fontSize: typography.size.headline,
    fontWeight: typography.weight.black,
    letterSpacing: typography.letterSpacing.tight,
  },
  character: {
    color: colors.textSecondary,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    letterSpacing: typography.letterSpacing.wide,
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, paddingTop: spacing.md },
  dot: {
    width: sizes.progressHeight,
    height: sizes.progressHeight,
    borderRadius: radii.pill,
    backgroundColor: colors.borderStrong,
  },
  dotActive: { backgroundColor: colors.accent },
  body: { color: colors.textSecondary, fontSize: typography.size.bodyLg },
  done: {
    color: colors.accent,
    fontFamily: typography.family.mono,
    fontSize: typography.size.bodyLg,
    fontWeight: typography.weight.bold,
    letterSpacing: typography.letterSpacing.wide,
  },
  footnote: { color: colors.textMuted, fontSize: typography.size.caption, textAlign: 'center' },
});
