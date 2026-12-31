import { View } from 'react-native';

import { GameIcon } from '@/components';
import { colors } from '@/theme/tokens';

/** On a picture: a perfect match (owner, 2026-12-31). Only for a real one, or it stops meaning anything. */
export function PerfectSign({ id }: { id: string }) {
  return (
    <View
      className="h-7 w-7 items-center justify-center rounded-[9px] bg-primary"
      testID={`perfect-${id}`}
    >
      <GameIcon name="swap" size={20} color={colors['on-primary']} />
    </View>
  );
}
