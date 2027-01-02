import { Image } from 'expo-image';
import { View } from 'react-native';

import { cn } from './cn';
import { Text } from './Text';

const SIGNS = {
  inbox: require('../../assets/images/inbox-filled.png') as number,
  library: require('../../assets/images/library-filled.png') as number,
  price: require('../../assets/images/price-filled.png') as number,
  search: require('../../assets/images/search-filled.png') as number,
  swap: require('../../assets/images/swap-filled.png') as number,
  wanted: require('../../assets/images/wanted-filled.png') as number,
};
export type SignName = keyof typeof SIGNS;

/** One of the app's own signs in gold, with the logo's W (scripts/signs.js): each part of the app has its own. */
export function Sign({ name, size = 24 }: { name: SignName; size?: number }) {
  return <Image source={SIGNS[name]} style={{ width: size, height: size }} accessible={false} />;
}

/** A price, written on the price sign. */
export function PriceTag({
  price,
  width = 124,
  testID,
}: {
  price: string;
  width?: number;
  testID?: string;
}) {
  return (
    <View
      className="justify-center"
      style={{
        width,
        height: (width * 20) / 48,
        // After the hole and the W, which are on the left in every language. In Hebrew the phone turns `left` into
        // right, which put the price on the W: so the tag has a direction of its own.
        direction: 'ltr',
        paddingStart: width * 0.37,
        paddingEnd: width * 0.06,
        transform: [{ rotate: '-6deg' }],
      }}
      testID={testID}
    >
      <Image
        source={require('../../assets/images/price-tag.png') as number}
        style={{ position: 'absolute', left: 0, top: 0, width, height: (width * 20) / 48 }}
        accessible={false}
      />
      <Text
        className="text-center font-display text-on-primary"
        style={{ fontSize: width * 0.22, lineHeight: width * 0.28 }}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {price}
      </Text>
    </View>
  );
}

/** A title with its part's sign before it (owner, 2027-01-01). */
export function SignHeading({
  sign,
  title,
  className,
}: {
  sign: SignName;
  title: string;
  className?: string;
}) {
  return (
    <View className={cn('shrink flex-row items-center gap-2', className)}>
      <Sign name={sign} size={32} />
      <Text variant="heading" className="shrink">
        {title}
      </Text>
    </View>
  );
}
