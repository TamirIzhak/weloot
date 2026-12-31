import { interpolate } from 'react-native-reanimated';

export const CHEST_OPENING_MS = 1100;
/** When the lid hits the chest. */
export const SHUTS = 0.6;

/**
 * How far the lid is open, 0–1: swings open, waits for the game, slams shut and jumps a little.
 */
export function lidOpen(progress: number): number {
  'worklet';
  return interpolate(
    progress,
    [0, 0.18, 0.26, 0.48, 0.55, SHUTS, 0.66, 0.72],
    [0, 1.12, 1, 1, 0.7, 0, 0.12, 0],
    'clamp',
  );
}

/** The chest flattens for a moment when the lid hits it. */
export function slam(progress: number) {
  'worklet';
  const hit = interpolate(progress, [SHUTS - 0.02, SHUTS + 0.03, 0.76], [0, 1, 0], 'clamp');
  return [{ scaleX: 1 + hit * 0.1 }, { scaleY: 1 - hit * 0.16 }];
}
