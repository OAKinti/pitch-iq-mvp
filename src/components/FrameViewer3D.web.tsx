import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { createFrameEngine, supportsWebGL, type FrameEngine } from './frameViewer/engine';
import { COLORWAYS, DEFAULT_COLORWAY, HOTSPOTS, MODEL_URL, type ColorwayId } from './frameViewer/config';
import type { FrameViewer3DProps } from './FrameViewer3D';
import { borders, colors, radii, spacing, typography } from '../theme/tokens';

export type { FrameViewer3DProps } from './FrameViewer3D';

type Status = 'loading' | 'ready' | 'fallback';

const SWATCH = spacing.lg;

export function FrameViewer3D({
  fallbackImage,
  label,
  testID = 'frame-viewer',
  modelUrl = MODEL_URL,
}: FrameViewer3DProps & { modelUrl?: string }) {
  const mountRef = useRef<unknown>(null);
  const engineRef = useRef<FrameEngine | null>(null);
  const [status, setStatus] = useState<Status>(() => (supportsWebGL() ? 'loading' : 'fallback'));
  const [colorway, setColorway] = useState<ColorwayId>(DEFAULT_COLORWAY);
  const [exploded, setExploded] = useState(false);
  const [labels, setLabels] = useState(true);

  useEffect(() => {
    if (status === 'fallback') return undefined;
    const container = mountRef.current as unknown as HTMLElement | null;
    if (!container) return undefined;
    let engine: FrameEngine | null = null;
    try {
      engine = createFrameEngine({
        container,
        modelUrl,
        initialColorway: DEFAULT_COLORWAY,
        onReady: () => setStatus('ready'),
        onError: () => {
          setStatus('fallback');
          engineRef.current?.dispose();
          engineRef.current = null;
        },
      });
    } catch {
      setStatus('fallback');
      return undefined;
    }
    engineRef.current = engine;
    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
    // The engine is created once per mount; later changes flow through the setters below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelUrl]);

  const pickColorway = useCallback((id: ColorwayId) => {
    setColorway(id);
    engineRef.current?.setColorway(id);
  }, []);
  const toggleExploded = useCallback(() => {
    setExploded((prev) => {
      engineRef.current?.setExploded(!prev);
      return !prev;
    });
  }, []);
  const toggleLabels = useCallback(() => {
    setLabels((prev) => {
      engineRef.current?.setHotspotsVisible(!prev);
      return !prev;
    });
  }, []);
  const reset = useCallback(() => engineRef.current?.resetView(), []);

  const showFallback = status === 'fallback';

  return (
    <View testID={testID} style={styles.wrap}>
      <View style={styles.stage}>
        {showFallback ? (
          <View testID="frame-viewer-fallback-wrap" style={styles.fallback}>
            <Image
              testID="frame-viewer-fallback"
              source={fallbackImage}
              style={styles.fallbackImage}
              resizeMode="contain"
              accessibilityLabel={`${label} frame`}
            />
          </View>
        ) : (
          <>
            <View ref={mountRef as never} testID="frame-viewer-mount" style={StyleSheet.absoluteFill} />
            {HOTSPOTS.map((h) => (
              <View
                key={h.id}
                testID={`frame-hotspot-${h.id}`}
                ref={(el) => engineRef.current?.setHotspotElement(h.id, el as unknown as HTMLElement | null)}
                style={styles.hotspot}
              >
                <View style={styles.hotspotDot} />
                <Text style={styles.hotspotText}>{h.label}</Text>
              </View>
            ))}
            {status === 'loading' ? (
              <View testID="frame-viewer-loading" style={styles.loading}>
                <ActivityIndicator color={colors.accent} />
                <Text style={styles.loadingText}>Loading 3D model</Text>
              </View>
            ) : (
              <Text testID="frame-viewer-hint" style={styles.hint}>
                Drag to spin · scroll to zoom · double-click to reset
              </Text>
            )}
          </>
        )}
      </View>

      {showFallback ? null : (
        <View style={styles.controls}>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {COLORWAYS.map((cw) => {
              const selected = cw.id === colorway;
              return (
                <Pressable
                  key={cw.id}
                  testID={`frame-colorway-${cw.id}`}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={cw.label}
                  onPress={() => pickColorway(cw.id)}
                  style={[styles.chip, selected && styles.chipSelected]}
                >
                  <View style={[styles.swatch, { backgroundColor: cw.swatch }]} />
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{cw.label}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={styles.chips}>
            <Pressable
              testID="frame-explode-toggle"
              accessibilityRole="switch"
              accessibilityState={{ checked: exploded }}
              onPress={toggleExploded}
              style={[styles.chip, exploded && styles.chipSelected]}
            >
              <Text style={[styles.chipText, exploded && styles.chipTextSelected]}>
                {exploded ? 'Assemble' : 'Exploded view'}
              </Text>
            </Pressable>
            <Pressable
              testID="frame-labels-toggle"
              accessibilityRole="switch"
              accessibilityState={{ checked: labels }}
              onPress={toggleLabels}
              style={[styles.chip, labels && styles.chipSelected]}
            >
              <Text style={[styles.chipText, labels && styles.chipTextSelected]}>Callouts</Text>
            </Pressable>
            <Pressable testID="frame-reset-view" accessibilityRole="button" onPress={reset} style={styles.chip}>
              <Text style={styles.chipText}>Reset view</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  stage: {
    width: '100%',
    aspectRatio: 4 / 3,
    overflow: 'hidden',
    backgroundColor: colors.surfaceRaised,
    borderWidth: borders.hairline,
    borderColor: colors.border,
    borderRadius: radii.lg,
  },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  fallbackImage: { width: '100%', height: '100%' },
  loading: {
    ...StyleSheet.absoluteFill as object,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  loadingText: {
    color: colors.textMuted,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    letterSpacing: typography.letterSpacing.wide,
  },
  hint: {
    position: 'absolute',
    bottom: spacing.sm,
    alignSelf: 'center',
    color: colors.textMuted,
    fontFamily: typography.family.mono,
    fontSize: typography.size.micro,
    letterSpacing: typography.letterSpacing.wide,
  },
  hotspot: {
    position: 'absolute',
    top: 0,
    left: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    opacity: 0,
    pointerEvents: 'none',
  },
  hotspotDot: {
    width: spacing.sm,
    height: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
    borderWidth: borders.hairline,
    borderColor: colors.bg,
  },
  hotspotText: {
    color: colors.textPrimary,
    backgroundColor: colors.scrim,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    fontFamily: typography.family.mono,
    fontSize: typography.size.micro,
    letterSpacing: typography.letterSpacing.wide,
  },
  controls: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.pill,
    borderWidth: borders.hairline,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  chipSelected: { borderColor: colors.accent, backgroundColor: colors.accentDim },
  chipText: {
    color: colors.textSecondary,
    fontFamily: typography.family.mono,
    fontSize: typography.size.caption,
    letterSpacing: typography.letterSpacing.wide,
  },
  chipTextSelected: { color: colors.accent },
  swatch: {
    width: SWATCH,
    height: SWATCH,
    borderRadius: radii.pill,
    borderWidth: borders.hairline,
    borderColor: colors.borderStrong,
  },
});
