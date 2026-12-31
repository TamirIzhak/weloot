import { Image } from 'expo-image';

const FILLED = require('../../assets/images/swap-filled.png') as number;

/** A perfect match: two cards changing places, in the colours of the badge and the chest (scripts/signs.js). */
export function SwapIcon({ size = 24 }: { size?: number }) {
  return <Image source={FILLED} style={{ width: size, height: size }} accessible={false} />;
}
