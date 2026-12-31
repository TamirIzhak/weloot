import { View } from 'react-native';

import { SwapIcon } from '@/components';

/** On a picture: a perfect match (owner, 2026-12-31). Only for a real one, or it stops meaning anything. */
export function PerfectSign({ id }: { id: string }) {
  return (
    <View
      className="h-8 w-8 items-center justify-center rounded-[9px] bg-bg/85"
      testID={`perfect-${id}`}
    >
      <SwapIcon size={24} />
    </View>
  );
}
