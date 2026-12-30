import { Image } from 'expo-image';

import { colors } from '@/theme/tokens';

const OUTLINE = require('../../assets/images/chest-outline.png') as number;
const FILLED = require('../../assets/images/chest-filled.png') as number;

/** The stash's small sign: an outlined chest, filled once the game is inside (like an empty and a full heart). */
export function ChestIcon({
  filled,
  size = 24,
  color = colors.primary,
}: {
  filled: boolean;
  size?: number;
  color?: string;
}) {
  return (
    <Image
      source={filled ? FILLED : OUTLINE}
      tintColor={color}
      style={{ width: size, height: size }}
      accessible={false}
    />
  );
}
