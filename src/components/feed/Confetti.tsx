import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { colors, feedTokens, radii } from '../../theme/tokens';

const PALETTE = [colors.accent, colors.telemetry, colors.crownGold, colors.warning, colors.white] as const;
const GOLDEN = 2.399963; // golden angle in radians: even spread without randomness
const FULL_TURN = 360;

interface Piece {
  readonly key: number;
  readonly dx: number;
  readonly rise: number;
  readonly fall: number;
  readonly spin: number;
  readonly color: string;
  readonly round: boolean;
}

function makePieces(count: number): Piece[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = i * GOLDEN;
    const lane = ((i * 7) % count) / count; // 0..1, deterministic
    return {
      key: i,
      dx: Math.sin(angle) * feedTokens.confettiSpread * (0.35 + lane * 0.65),
      rise: feedTokens.confettiRise * (0.5 + lane * 0.5),
      fall: feedTokens.confettiFall * (0.7 + (1 - lane) * 0.5),
      spin: FULL_TURN * feedTokens.confettiSpins * (i % 2 === 0 ? 1 : -1),
      color: PALETTE[i % PALETTE.length] as string,
      round: i % 3 === 0,
    };
  });
}

/**
 * One burst of tokens-coloured shapes from the top centre of its parent. Decorative: no touch handling,
 * hidden from assistive tech, and skipped entirely under reduced motion.
 */
export function Confetti({ testID = 'celebrate-confetti' }: { testID?: string }) {
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;
  const pieces = useMemo(() => makePieces(feedTokens.confettiCount), []);

  useEffect(() => {
    if (reduced) return undefined;
    const run = Animated.timing(progress, {
      toValue: 1,
      duration: feedTokens.confettiMs,
      easing: Easing.out(Easing.quad),
      useNativeDriver: Platform.OS !== 'web',
    });
    run.start();
    return () => run.stop();
  }, [reduced, progress]);

  if (reduced) return null;
  return (
    <View
      testID={testID}
      pointerEvents="none"
      style={styles.layer}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {pieces.map((p) => (
        <Animated.View
          key={p.key}
          style={[
            styles.piece,
            p.round && styles.round,
            {
              backgroundColor: p.color,
              opacity: progress.interpolate({ inputRange: [0, 0.08, 0.75, 1], outputRange: [0, 1, 1, 0] }),
              transform: [
                { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, p.dx] }) },
                {
                  translateY: progress.interpolate({
                    inputRange: [0, 0.3, 1],
                    outputRange: [0, -p.rise, p.fall],
                  }),
                },
                {
                  rotate: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0deg', `${p.spin}deg`],
                  }),
                },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { ...StyleSheet.absoluteFill, alignItems: 'center', overflow: 'hidden' },
  piece: {
    position: 'absolute',
    top: feedTokens.confettiRise,
    width: feedTokens.confettiPieceW,
    height: feedTokens.confettiPieceH,
    borderRadius: radii.sm,
  },
  round: { width: feedTokens.confettiPieceW, height: feedTokens.confettiPieceW, borderRadius: radii.pill },
});
