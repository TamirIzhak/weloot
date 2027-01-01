import { View } from 'react-native';

import { Sign } from '@/components';
import { GameCover } from '@/features/catalog/GameCovers';
import { sidesFor } from '@/features/offers/stage';

/** An offer in small: what I give and what I get, one cover of each, or the money sign. */
export function SwapPair({
  offer,
  me,
  width = 34,
}: {
  offer: Parameters<typeof sidesFor>[0];
  me: string;
  width?: number;
}) {
  const { give, get, giveCash, getCash, sale } = sidesFor(offer, me);
  const sign = Math.round(width * 0.76);
  const overlap = -Math.round(sign * 0.27);
  return (
    <View className="flex-row items-center justify-center">
      {give[0] ? (
        <GameCover game={give[0]} width={width} />
      ) : giveCash > 0 ? (
        <Sign name="price" size={width} />
      ) : null}
      {sale ? (
        <View style={{ width: 6 }} />
      ) : (
        <View
          className="z-10"
          style={{ marginStart: give[0] ? overlap : 0, marginEnd: get[0] ? overlap : 0 }}
        >
          <Sign name="swap" size={sign} />
        </View>
      )}
      {get[0] ? (
        <GameCover game={get[0]} width={width} />
      ) : getCash > 0 ? (
        <Sign name="price" size={width} />
      ) : null}
    </View>
  );
}
