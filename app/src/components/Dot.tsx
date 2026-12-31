import { View } from 'react-native';

import { cn } from './cn';

/** Something new is here, or behind this. The control it sits on says so in its label. */
export function Dot({ className, testID }: { className?: string; testID: string }) {
  return (
    <View
      className={cn('h-3 w-3 rounded-full border-2 border-bg bg-danger', className)}
      pointerEvents="none"
      testID={testID}
    />
  );
}
