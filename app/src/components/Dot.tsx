import { View } from 'react-native';

import { cn } from './cn';

/** Something new is here, or behind this. The control it sits on says so in its label. Gold on a cover: a Nintendo strip is red. */
export function Dot({
  className,
  onCover,
  testID,
}: {
  className?: string;
  onCover?: boolean;
  testID: string;
}) {
  return (
    <View
      className={cn(
        'h-3 w-3 rounded-full border-2 border-bg',
        onCover ? 'bg-primary' : 'bg-danger',
        className,
      )}
      pointerEvents="none"
      testID={testID}
    />
  );
}
