import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** `tick`: a gesture went far enough. `thud`: something landed. `success`: a deal moved forward. */
export type Feeling = 'tick' | 'thud' | 'success';

type FeelStore = { on: boolean; setOn: (on: boolean) => void };

/** Settings → Vibration, on this phone. */
export const useFeel = create<FeelStore>()(
  persist((set) => ({ on: true, setOn: (on) => void set({ on }) }), {
    name: 'weloot.feel',
    storage: createJSONStorage(() => AsyncStorage),
    partialize: ({ on }) => ({ on }),
  }),
);

const { AndroidHaptics, ImpactFeedbackStyle, NotificationFeedbackType } = Haptics;

/** Android's own touch feedback: it follows the phone's touch vibration setting. */
const ANDROID = {
  tick: AndroidHaptics.Clock_Tick,
  thud: AndroidHaptics.Context_Click,
  success: AndroidHaptics.Confirm,
};
const IOS = {
  tick: () => Haptics.selectionAsync(),
  thud: () => Haptics.impactAsync(ImpactFeedbackStyle.Medium),
  success: () => Haptics.notificationAsync(NotificationFeedbackType.Success),
};

/**
 * A short vibration, for the few moments that earn one (#235): not for ordinary buttons, tabs or scrolling. Phones that
 * can't, stay still.
 */
export function feel(feeling: Feeling): void {
  if (!useFeel.getState().on) return;
  if (Platform.OS === 'ios') IOS[feeling]().catch(() => undefined);
  if (Platform.OS !== 'android') return;
  Haptics.performAndroidHapticsAsync(ANDROID[feeling]).catch(() => {
    // Confirm needs Android 11.
    if (feeling === 'success')
      Haptics.performAndroidHapticsAsync(AndroidHaptics.Long_Press).catch(() => undefined);
  });
}
