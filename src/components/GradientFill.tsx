import React, { useId } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';

/**
 * Absolute-fill gradient layer drawn with react-native-svg (already a dependency, works on web and native).
 * `radial` paints a soft glow that fades to the second stop from the chosen anchor; linear runs top to bottom.
 */
export function GradientFill({
  stops,
  radial = false,
  anchor = 'top',
  style,
}: {
  stops: readonly string[];
  radial?: boolean;
  anchor?: 'top' | 'center' | 'bottom-right';
  style?: StyleProp<ViewStyle>;
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const cx = anchor === 'bottom-right' ? '100%' : '50%';
  const cy = anchor === 'center' ? '50%' : anchor === 'bottom-right' ? '100%' : '0%';
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, style]}>
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          {radial ? (
            <RadialGradient id={id} cx={cx} cy={cy} rx="75%" ry="75%" fx={cx} fy={cy}>
              {stops.map((c, i) => (
                <Stop key={i} offset={i / Math.max(1, stops.length - 1)} stopColor={c} />
              ))}
            </RadialGradient>
          ) : (
            <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              {stops.map((c, i) => (
                <Stop key={i} offset={i / Math.max(1, stops.length - 1)} stopColor={c} />
              ))}
            </LinearGradient>
          )}
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}
