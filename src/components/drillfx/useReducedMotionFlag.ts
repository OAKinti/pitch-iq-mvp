import { useReducedMotion } from 'react-native-reanimated';

/** Single place the drillfx pieces read the reduced-motion preference (pops and bursts are skipped when true). */
export function useReducedMotionFlag(): boolean {
  return Boolean(useReducedMotion());
}
