/**
 * PitchIQ Broadcast HUD design tokens — the ONLY place raw colors and
 * magic numbers may live. `npm run lint:tokens` fails if a hex/rgba literal
 * or numeric spacing value appears in src/screens or src/components.
 *
 * Direction: dark-mode athletic broadcast telemetry. Obsidian/carbon surfaces,
 * electric pitch-lime for "go/primary", ice-cyan for live telemetry, amber for
 * warnings, crimson for errors. Numerals are tabular monospace.
 */
import { Platform } from 'react-native';

const palette = {
  obsidian950: '#07090B',
  obsidian900: '#0B0E11',
  carbon850: '#10151A',
  carbon800: '#151B21',
  carbon700: '#1D252D',
  carbon600: '#2A343E',
  slate400: '#7D8A97',
  slate300: '#A3AFBA',
  frost100: '#E8EEF2',
  white: '#FFFFFF',
  lime500: '#C6FF00',
  lime400: '#D4FF3D',
  lime900: '#2C3A00',
  cyan400: '#38E1FF',
  cyan900: '#06303A',
  amber400: '#FFB547',
  crimson500: '#FF3D5A',
  gold400: '#FFD54A',
  silver300: '#C9D3DC',
  transparent: 'transparent',
  scrim: 'rgba(7, 9, 11, 0.72)',
  limeGlow: 'rgba(198, 255, 0, 0.18)',
  cyanGlow: 'rgba(56, 225, 255, 0.16)',
  gridLine: 'rgba(232, 238, 242, 0.06)',
  // Additive (ux slice): layered-surface helpers. Palette values above are unchanged.
  bronze400: '#D08A55',
  edgeLight: 'rgba(232, 238, 242, 0.10)',
  limeBorder: 'rgba(198, 255, 0, 0.42)',
  cyanBorder: 'rgba(56, 225, 255, 0.38)',
  limeWash: 'rgba(198, 255, 0, 0.08)',
  cyanWash: 'rgba(56, 225, 255, 0.08)',
  limeGlowStrong: 'rgba(198, 255, 0, 0.30)',
  cyanGlowStrong: 'rgba(56, 225, 255, 0.28)',
  clear: 'rgba(7, 9, 11, 0)',
  shadowDeep: 'rgba(0, 0, 0, 0.55)',
  shadowSoft: 'rgba(0, 0, 0, 0.35)',
} as const;

export const colors = {
  bg: palette.obsidian950,
  surface: palette.obsidian900,
  surfaceRaised: palette.carbon850,
  surfaceHigh: palette.carbon800,
  border: palette.carbon700,
  borderStrong: palette.carbon600,
  gridLine: palette.gridLine,
  scrim: palette.scrim,

  textPrimary: palette.frost100,
  textSecondary: palette.slate300,
  textMuted: palette.slate400,
  textOnAccent: palette.obsidian950,

  accent: palette.lime500,
  accentPressed: palette.lime400,
  accentDim: palette.lime900,
  accentGlow: palette.limeGlow,

  telemetry: palette.cyan400,
  telemetryDim: palette.cyan900,
  telemetryGlow: palette.cyanGlow,

  warning: palette.amber400,
  danger: palette.crimson500,
  crownGold: palette.gold400,
  crownSilver: palette.silver300,

  surfaceGlass: palette.carbon850,
  edgeLight: palette.edgeLight,
  accentBorder: palette.limeBorder,
  telemetryBorder: palette.cyanBorder,
  accentWash: palette.limeWash,
  telemetryWash: palette.cyanWash,
  accentGlowStrong: palette.limeGlowStrong,
  telemetryGlowStrong: palette.cyanGlowStrong,
  clear: palette.clear,
  focusRing: palette.cyan400,
  medalGold: palette.gold400,
  medalSilver: palette.silver300,
  medalBronze: palette.bronze400,

  skeletonJoint: palette.cyan400,
  skeletonBone: palette.lime500,

  transparent: palette.transparent,
  white: palette.white,
} as const;

/** 4-pt spacing scale. */
export const spacing = {
  none: 0,
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
  section: 64,
  gutter: 16,
} as const;

export const radii = {
  none: 0,
  sm: 4,
  md: 8,
  lg: 14,
  xl: 20,
  pill: 999,
} as const;

export const borders = {
  hairline: 1,
  thick: 2,
  accent: 3,
} as const;

// Web gets deliberate system stacks (no font download): a sporty condensed face for display, a modern mono for HUD data.
const mono = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'ui-monospace, "SF Mono", "Cascadia Mono", Consolas, "Roboto Mono", monospace',
});
const display = Platform.select({
  ios: 'System',
  android: 'sans-serif-condensed',
  default: 'Bahnschrift, "DIN Condensed", "Avenir Next Condensed", "Arial Narrow", system-ui, sans-serif',
});

export const typography = {
  family: { mono, display },
  size: {
    micro: 10,
    caption: 12,
    body: 14,
    bodyLg: 16,
    lead: 18,
    title: 20,
    heading: 24,
    headline: 28,
    h1: 36,
    display: 44,
    displayLg: 56,
    hero: 88,
    ovr: 120,
  },
  lineHeight: {
    tight: 1.05,
    snug: 1.2,
    normal: 1.35,
    relaxed: 1.5,
  },
  weight: {
    regular: '400',
    medium: '600',
    bold: '800',
    black: '900',
  },
  letterSpacing: {
    display: -1.5,
    tight: -0.5,
    normal: 0,
    wide: 1.2,
    hud: 2.4,
  },
  /** Spread into any Text style that renders live numbers. */
  tabular: { fontVariant: ['tabular-nums'] as ('tabular-nums')[] },
} as const;

export const sizes = {
  touchTarget: 48,
  buttonHeight: 52,
  iconSm: 16,
  iconMd: 24,
  jointDot: 8,
  statBarHeight: 6,
  hudCorner: 14,
  telemetryMinWidth: 96,
  stageAspect: 0.75,
  ovrCardWidth: 300,
  avatar: 36,
  progressHeight: 8,
  toggleWidth: 52,
  toggleHeight: 30,
  toggleKnob: 24,
  iconLg: 32,
  iconXl: 48,
  avatarLg: 56,
  medal: 32,
  tabBarHeight: 64,
  topBarHeight: 64,
  tileMinWidth: 240,
  heroCardMax: 440,
  ovrRing: 248,
  ovrRingStroke: 6,
  focusOffset: 2,
  focusWidth: 2,
  accentRail: 3,
  podiumTall: 112,
  podiumMid: 88,
  podiumLow: 72,
} as const;

/** Layout: laptop shell. Content is centred and capped; columns start at `wideBreakpoint`. */
export const layout = {
  contentMax: 1100,
  contentNarrow: 640,
  wideBreakpoint: 900,
  columnMin: 320,
} as const;

/** Elevation encodes depth, glow encodes brand/live emphasis. CSS-like strings (RN 0.76+ `boxShadow`). */
export const shadows = {
  card: '0 10px 30px 0 rgba(0, 0, 0, 0.45)',
  raised: '0 18px 44px 0 rgba(0, 0, 0, 0.55)',
  glowAccent: '0 0 28px 0 rgba(198, 255, 0, 0.30)',
  glowAccentSoft: '0 0 18px 0 rgba(198, 255, 0, 0.18)',
  glowTelemetry: '0 0 24px 0 rgba(56, 225, 255, 0.28)',
  none: '0 0 0 0 rgba(0, 0, 0, 0)',
} as const;

/** Gradient stop lists consumed by the SVG `GradientFill` helper (no extra native dependency). */
export const gradients = {
  card: [palette.carbon800, palette.carbon850],
  cardAccent: [palette.limeWash, palette.carbon850],
  cardTelemetry: [palette.cyanWash, palette.carbon850],
  cta: [palette.lime400, palette.lime500],
  page: [palette.obsidian900, palette.obsidian950],
  glowLime: [palette.limeGlowStrong, palette.clear],
  glowCyan: [palette.cyanGlowStrong, palette.clear],
} as const;

export const motion = {
  duration: { instant: 90, fast: 160, base: 240, slow: 420, count: 900, reveal: 700, ovrCount: 1400 },
  stagger: 70,
  hoverLift: 2,
  pressScale: 0.96,
  spring: { damping: 18, stiffness: 220, mass: 0.8 },
} as const;

export const opacity = {
  disabled: 0.4,
  muted: 0.64,
  full: 1,
} as const;

export const zIndex = { base: 0, overlay: 10, toast: 20 } as const;

/** Instagram Stories pasteboard background gradient (hex strings required by IG). */
export const shareColors = {
  storyTop: palette.obsidian900,
  storyBottom: palette.carbon800,
} as const;

export const tokens = {
  colors,
  spacing,
  radii,
  borders,
  typography,
  sizes,
  motion,
  opacity,
  zIndex,
  shareColors,
  layout,
  shadows,
  gradients,
} as const;
export type Tokens = typeof tokens;
export default tokens;

/**
 * Career hub (slice `career`): flame, season path, daily-goal ring, week chart and trophy tiles.
 * Appended last so slice merges stay conflict-free; values reuse the frozen palette.
 */
export const careerTokens = {
  colors: {
    flame: palette.amber400,
    flameCore: palette.gold400,
    flameOff: palette.slate400,
    nodeDone: palette.lime500,
    nodeLockedFill: palette.carbon800,
    nodeLockedEdge: palette.carbon600,
    trackIdle: palette.carbon700,
    trophyEarned: palette.gold400,
    trophySilhouette: palette.carbon600,
  },
  sizes: {
    ring: 104,
    ringStroke: 10,
    flame: 30,
    flameLg: 40,
    xpBar: 12,
    node: 76,
    nodeIcon: 30,
    nodeBadge: 24,
    pathConnectorW: 6,
    pathConnectorH: 28,
    pathLabelW: 168,
    bubbleCaret: 8,
    chartHeight: 96,
    chartBar: 22,
    chartBarMin: 4,
    trophyTile: 148,
    trophyMedal: 56,
    potentialTrack: 10,
    potentialMarker: 4,
    homeIcon: 24,
  },
  /** Horizontal zig-zag offsets (px) for successive path nodes. */
  pathOffsets: [0, 56, 0, -56, 0, 56] as readonly number[],
  /** Phone cap so the path never leaves a 360 px screen. */
  pathOffsetPhone: [0, 40, 0, -40, 0, 40] as readonly number[],
  motion: {
    pulseMs: 900,
    flameMs: 700,
    bubbleMs: 800,
    pulseScale: 1.08,
    flameScale: 1.12,
    bubbleLift: 4,
  },
  opacity: { silhouette: 0.55, ghost: 0.35 },
} as const;

/** Feed slice: post-drill celebration, squad activity feed. Append-only; nothing above uses these. */
export const feedTokens = {
  /** Celebration timings (ms). */
  countMs: 1100,
  confettiMs: 1900,
  pulseMs: 180,
  kudosPopMs: 140,
  /** Confetti. */
  confettiCount: 36,
  confettiPieceW: 8,
  confettiPieceH: 12,
  confettiSpread: 150,
  confettiRise: 90,
  confettiFall: 260,
  confettiSpins: 3,
  /** Celebration pieces. */
  flameSize: 32,
  goalRing: 64,
  goalRingStroke: 7,
  xpBarHeight: 12,
  pulseScale: 1.28,
  kudosScale: 1.4,
  /** Feed cards. */
  sparkHeight: 40,
  sparkGap: 3,
  sparkMinBar: 4,
  feedColumnMax: 560,
  sideColumnWidth: 320,
  kudosHeight: 40,
  pbDot: 6,
  weekBarHeight: 36,
} as const;

/**
 * drillfx slice (DD-BULLISH): in-session game feel on the drill screen and the onboarding coach.
 * Additive only: every value here is new, nothing above is edited.
 */
export const drillfxTokens = {
  /** Touches per combo level ("x2 Combo" at 10, "x3 Combo" at 20 ...). */
  comboStep: 10,
  /** Legs in the agility shuttle (matches the drill engine config). */
  shuttleLegs: 6,
  /** Ball mastery duration, used only to draw the session progress bar. */
  ballDurationMs: 30000,
  /** Expected XP range for one drill, mirrors `xpForResult` (40 base + up to 60). */
  xpMin: 40,
  xpMax: 100,
  pop: { scale: 1.18, upMs: 90, downMs: 160 },
  burstMs: 1800,
  toast: { minGapMs: 6000, visibleMs: 2600, maxWidth: 360, offset: 12 },
  segmentHeight: 10,
  progressHeight: 10,
  chipMinWidth: 96,
  ringSize: 64,
  ringStroke: 7,
  flameSize: 36,
  coachAvatar: 64,
  coachGlyph: 48,
  bubbleTail: 12,
  stepSegmentHeight: 6,
  stepDot: 8,
  stepDotActive: 22,
  colors: {
    flame: palette.amber400,
    flameCore: palette.gold400,
    ring: palette.lime500,
    ringTrack: palette.carbon700,
    ball: palette.frost100,
    ballPatch: palette.obsidian950,
  },
} as const;
