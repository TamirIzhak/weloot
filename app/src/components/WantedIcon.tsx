import { Image } from 'expo-image';

import { colors } from '@/theme/tokens';

const OUTLINE = require('../../assets/images/wanted-outline.png') as number;
const FILLED = require('../../assets/images/wanted-filled.png') as number;

/** What the user looks for: an outlined sheriff's badge, filled once the game is on the list. */
export function WantedIcon({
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
