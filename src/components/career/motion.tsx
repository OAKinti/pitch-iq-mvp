import React, { useEffect, useState } from 'react';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import type { StyleProp, ViewStyle } from 'react-native';
import { careerTokens, colors, motion } from '../../theme/tokens';

const FRAME_MS = 16;
const CUBIC = 3;

/** Eased 0 -> target over `motion.duration.count`. Reduced motion (or a zero target) jumps to the target. */
export function useEased(target: number, reduced: boolean): number {
  const [value, setValue] = useState(reduced ? target : 0);
  useEffect(() => {
    if (reduced || target <= 0) {
      setValue(target);
      return undefined;
    }
    const start = Date.now();
    const id = setInterval(() => {
      const t = Math.min(1, (Date.now() - start) / motion.duration.count);
      setValue(target * (1 - Math.pow(1 - t, CUBIC)));
      if (t >= 1) clearInterval(id);
    }, FRAME_MS);
    return () => clearInterval(id);
  }, [target, reduced]);
  return value;
}

/** Gentle looping scale (and optional lift) for flames, the next node and the Start bubble. Static when reduced. */
export function Pulse({
  children,
  active = true,
  scale = careerTokens.motion.pulseScale,
  lift = 0,
  durationMs = careerTokens.motion.pulseMs,
  style,
}: {
  children: React.ReactNode;
  active?: boolean;
  scale?: number;
  lift?: number;
  durationMs?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (reduced || !active) {
      v.value = 0;
      return;
    }
    v.value = withRepeat(
      withSequence(
        withTiming(1, { duration: durationMs, easing: Easing.inOut(Easing.quad) }),
        withTiming(0, { duration: durationMs, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      false,
    );
  }, [reduced, active, durationMs, v]);
  const animated = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + (scale - 1) * v.value }, { translateY: -lift * v.value }],
  }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

const FLAME_PATH = 'M12 2c.8 3.4 5.2 5.6 5.2 10.4A5.2 5.2 0 0 1 12 17.6a5.2 5.2 0 0 1-5.2-5.2c0-2 .9-3.5 2-4.6.3 1.5.9 2.3 1.9 2.6C10.2 7.6 10.8 4.6 12 2z';
const FLAME_CORE = 'M12 21.5a3.3 3.3 0 0 1-3.3-3.3c0-1.7 1.6-2.7 3.3-5 1.7 2.3 3.3 3.3 3.3 5a3.3 3.3 0 0 1-3.3 3.3z';

/** Inline flame glyph (own artwork, drawn here). Grey when `lit` is false. */
export function Flame({ size = careerTokens.sizes.flame, lit = true }: { size?: number; lit?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no">
      <Path d={FLAME_PATH} fill={lit ? careerTokens.colors.flame : careerTokens.colors.flameOff} />
      <Path d={FLAME_CORE} fill={lit ? careerTokens.colors.flameCore : colors.borderStrong} />
    </Svg>
  );
}

const HOME_PATH = 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5';
/** Inline house glyph for the Home tab (the shared icon set has none). */
export function HomeGlyph({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden importantForAccessibility="no">
      <Path d={HOME_PATH} stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}
