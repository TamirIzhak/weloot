import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { PLATFORMS, type PlatformKey } from '@weloot/shared';

type HomeConsoleStore = {
  /** Home shows only this console's games; `null` = all. */
  platform: PlatformKey | null;
  setPlatform: (platform: PlatformKey | null) => void;
};

/** The console chosen at the top of Home, remembered on the device. */
export const useHomeConsole = create<HomeConsoleStore>()(
  persist((set) => ({ platform: null, setPlatform: (platform) => set({ platform }) }), {
    name: 'weloot.homeConsole',
    storage: createJSONStorage(() => AsyncStorage),
    partialize: (state) => ({ platform: state.platform }),
    merge: (persisted, current) => {
      const platform = (persisted as Partial<HomeConsoleStore> | undefined)?.platform;
      return { ...current, platform: platform && platform in PLATFORMS ? platform : null };
    },
  }),
);
