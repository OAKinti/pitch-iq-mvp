import { colors } from '../../theme/tokens';

export type PartName = 'front' | 'arm_left' | 'arm_right' | 'band_left' | 'band_right';
export const PART_NAMES: readonly PartName[] = ['front', 'arm_left', 'arm_right', 'band_left', 'band_right'];

export type ColorwayId = 'obsidian' | 'frost' | 'lime' | 'cyan';

export interface Colorway {
  id: ColorwayId;
  label: string;
  /** Hex strings from tokens, one per part. */
  parts: Record<PartName, string>;
  /** Swatch shown on the chip. */
  swatch: string;
  roughness: number;
  metalness: number;
}

const dark = colors.surfaceHigh;

export const COLORWAYS: readonly Colorway[] = [
  {
    id: 'obsidian',
    label: 'Obsidian matte',
    swatch: colors.surfaceHigh,
    roughness: 0.78,
    metalness: 0.05,
    parts: { front: dark, arm_left: dark, arm_right: dark, band_left: dark, band_right: dark },
  },
  {
    id: 'frost',
    label: 'Frost white',
    swatch: colors.textPrimary,
    roughness: 0.42,
    metalness: 0.05,
    parts: {
      front: colors.textPrimary,
      arm_left: colors.textPrimary,
      arm_right: colors.textPrimary,
      band_left: colors.crownSilver,
      band_right: colors.crownSilver,
    },
  },
  {
    id: 'lime',
    label: 'Lime accent',
    swatch: colors.accent,
    roughness: 0.55,
    metalness: 0.05,
    parts: { front: dark, arm_left: colors.accent, arm_right: colors.accent, band_left: dark, band_right: dark },
  },
  {
    id: 'cyan',
    label: 'Carbon + cyan',
    swatch: colors.telemetry,
    roughness: 0.5,
    metalness: 0.1,
    parts: {
      front: colors.surfaceRaised,
      arm_left: colors.surfaceRaised,
      arm_right: colors.surfaceRaised,
      band_left: colors.telemetry,
      band_right: colors.telemetry,
    },
  },
];

export const DEFAULT_COLORWAY: ColorwayId = 'obsidian';

export interface HotspotDef {
  id: string;
  label: string;
}

export const HOTSPOTS: readonly HotspotDef[] = [
  { id: 'side', label: '106° side view' },
  { id: 'arms', label: 'Hinged arms' },
  { id: 'nose', label: 'Nose saddle' },
  { id: 'band', label: 'Strap-back band' },
  { id: 'pod', label: 'Sensor pod — Concept preview' },
];

// Versioned name: a CDN keeps a cached miss for a path requested before the file existed.
export const MODEL_URL = '/models/fieldvzn-rev05.glb';

export function getColorway(id: ColorwayId): Colorway {
  return COLORWAYS.find((c) => c.id === id) ?? COLORWAYS[0]!;
}
