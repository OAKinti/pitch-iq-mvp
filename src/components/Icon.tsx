import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { colors, sizes } from '../theme/tokens';

/** One consistent stroke icon set (24-grid, rounded caps). No emoji icons anywhere in the UI. */
const circle = (cx: number, cy: number, r: number): string =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

const GLYPHS = {
  train: 'M13 2L4 14h7l-1 8 9-12h-7l1-8z',
  card: 'M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8 8h8M8 12h5M8 16h3',
  squad: `${circle(9, 8, 3)}M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6${circle(17, 9, 2.5)}M17 14c2.5 0 4.5 2 4.5 5`,
  gear: `${circle(7, 15, 3.5)}${circle(17, 15, 3.5)}M10.5 15h3M3.5 15L5 8M20.5 15L19 8`,
  check: 'M5 12.5l4.5 4.5L19 7.5',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  target: `${circle(12, 12, 9)}${circle(12, 12, 5)}${circle(12, 12, 1)}`,
  camera: `M4 8h3l2-3h6l2 3h3v11H4z${circle(12, 13, 3.5)}`,
  shield: 'M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0zM8 6H5v2a3 3 0 0 0 3 3M16 6h3v2a3 3 0 0 1-3 3M12 13v4M8 20h8',
  share: 'M12 15V4M8 8l4-4 4 4M5 13v6h14v-6',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  play: 'M7 4l13 8-13 8z',
  mic: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4',
  chart: 'M4 20V11M10 20V4M16 20v-7M22 20H2',
  user: `${circle(12, 8, 4)}M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8`,
  back: 'M19 12H5M11 6l-6 6 6 6',
  replay: 'M4 12a8 8 0 1 0 3-6.2M4 4v5h5',
} as const;

export type IconName = keyof typeof GLYPHS;
const STROKE = 1.75;

export function Icon({
  name,
  size = sizes.iconMd,
  color = colors.textPrimary,
  strokeWidth = STROKE,
}: {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessibilityElementsHidden importantForAccessibility="no">
      <Path d={GLYPHS[name]} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}
