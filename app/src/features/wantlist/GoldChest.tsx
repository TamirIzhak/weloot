import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { colors } from '@/theme/tokens';

import { lidFromFront } from './lid';

const LID = require('../../../assets/images/chest-lid.png') as number;
const BODY = require('../../../assets/images/chest-body.png') as number;

/** The app's gold chest, with a lid on a hinge at its back: `open` is 0 when shut and 1 when open. */
export function GoldChest({
  size,
  open,
  children,
}: {
  size: number;
  open: SharedValue<number>;
  /** Goes in: in front of the lid, behind the box. */
  children?: ReactNode;
}) {
  const lidHeight = size * 0.31;
  const lid = useAnimatedStyle(() => {
    const { inside, front } = lidFromFront(open.get());
    return { transform: [{ translateY: -inside * lidHeight }, { scaleY: front }] };
  });
  const inside = useAnimatedStyle(() => ({
    height: size * 0.08 + lidFromFront(open.get()).inside * lidHeight,
  }));
  const image = { position: 'absolute', width: size, height: size } as const;
  return (
    <>
      {/* The dark inside: under the lid, and all of the lid's inside when it stands open behind the box. */}
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: size * 0.13,
            bottom: size * 0.46,
            width: size * 0.74,
            borderLeftWidth: 2,
            borderRightWidth: 2,
            borderColor: colors.border,
            backgroundColor: colors['on-primary'],
          },
          inside,
        ]}
      />
      <Animated.View style={[image, { transformOrigin: '50% 47%' }, lid]}>
        <Image source={LID} style={{ width: size, height: size }} accessible={false} />
      </Animated.View>
      {children}
      <Image source={BODY} style={image} accessible={false} />
    </>
  );
}
