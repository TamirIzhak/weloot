import { View, useWindowDimensions } from 'react-native';

import { Block, Loading } from '@/components';

import { gridLayout, useGridDensity } from './density';

const GAP = 12;
const GUTTER = 16;

/** The listing grid while it loads, with as many per row as the user chose. */
export function LoadingGrid({ testID }: { testID?: string }) {
  const density = useGridDensity((s) => s.density);
  const { width } = useWindowDimensions();
  const { tileWidth, tileHeight } = gridLayout(width - GUTTER * 2, density, GAP);
  return (
    <Loading className="flex-row flex-wrap gap-3 px-4" testID={testID}>
      {Array.from({ length: density === 1 ? 6 : density * 3 }, (_, i) => (
        <View key={i} style={{ width: Math.floor(tileWidth), height: tileHeight }}>
          <Block className="flex-1 rounded-card" />
        </View>
      ))}
    </Loading>
  );
}
