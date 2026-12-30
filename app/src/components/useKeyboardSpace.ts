import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * How much of the screen's bottom the keyboard covers, 0 while it's closed. The app draws edge to edge, so Android
 * doesn't shrink the screen for the keyboard: whatever has to stay above it needs this much space below.
 */
export function useKeyboardSpace(): number {
  const { bottom } = useSafeAreaInsets();
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const shown = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (event) =>
      setHeight(event.endCoordinates.height),
    );
    const hidden = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setHeight(0),
    );
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  if (height === 0) return 0;
  // Android reports the height without the phone's navigation bar below it.
  return Platform.OS === 'android' ? height + bottom : height;
}
