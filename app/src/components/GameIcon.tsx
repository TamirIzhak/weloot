import { Image } from 'expo-image';

import { type PlatformKey } from '@weloot/shared';

import { colors } from '@/theme/tokens';

const ICONS = {
  acceptable: require('../../assets/images/icons/acceptable.png') as number,
  adventure: require('../../assets/images/icons/adventure.png') as number,
  cartridge: require('../../assets/images/icons/cartridge.png') as number,
  case: require('../../assets/images/icons/case.png') as number,
  chest: require('../../assets/images/chest-outline.png') as number,
  wanted: require('../../assets/images/wanted-outline.png') as number,
  disc: require('../../assets/images/icons/disc.png') as number,
  distance: require('../../assets/images/icons/distance.png') as number,
  fighting: require('../../assets/images/icons/fighting.png') as number,
  filter: require('../../assets/images/icons/filter.png') as number,
  good: require('../../assets/images/icons/good.png') as number,
  indie: require('../../assets/images/icons/indie.png') as number,
  like_new: require('../../assets/images/icons/like_new.png') as number,
  new_sealed: require('../../assets/images/icons/new_sealed.png') as number,
  party: require('../../assets/images/icons/party.png') as number,
  photos: require('../../assets/images/icons/photos.png') as number,
  platformer: require('../../assets/images/icons/platformer.png') as number,
  puzzle: require('../../assets/images/icons/puzzle.png') as number,
  racing: require('../../assets/images/icons/racing.png') as number,
  rpg: require('../../assets/images/icons/rpg.png') as number,
  sale: require('../../assets/images/icons/sale.png') as number,
  shooter: require('../../assets/images/icons/shooter.png') as number,
  simulator: require('../../assets/images/icons/simulator.png') as number,
  sort: require('../../assets/images/icons/sort.png') as number,
  sport: require('../../assets/images/icons/sport.png') as number,
  strategy: require('../../assets/images/icons/strategy.png') as number,
  swap: require('../../assets/images/icons/swap.png') as number,
  // One sign for swapping everywhere: the lines here, and gold with the W for a perfect match (SwapIcon).
  trade: require('../../assets/images/icons/swap.png') as number,
};

export type GameIconName = keyof typeof ICONS;

/** What a console's games come on. Our own drawing, always beside the console's name: the logos are trademarks. */
export const mediumIcon = (platform: PlatformKey): GameIconName =>
  platform === 'switch' || platform === 'switch2' ? 'cartridge' : 'disc';

/** One of the app's own line icons (drawn by scripts/draw-icons.js). Always beside words, so screen readers skip it. */
export function GameIcon({
  name,
  size = 20,
  color = colors.primary,
}: {
  name: GameIconName;
  size?: number;
  color?: string;
}) {
  return (
    <Image
      source={ICONS[name]}
      tintColor={color}
      style={{ width: size, height: size }}
      accessible={false}
    />
  );
}
