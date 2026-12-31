import { Image } from 'expo-image';

import { colors } from '@/theme/tokens';

const OUTLINE = require('../../assets/images/chest-outline.png') as number;
const FILLED = require('../../assets/images/chest-filled.png') as number;

/** The stash's small sign: the games the user has. */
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
      // Filled, it has its own colours: gold with the logo's wine W (scripts/signs.js).
      tintColor={filled ? undefined : color}
      style={{ width: size, height: size }}
      accessible={false}
    />
  );
}
