import { Tabs } from 'expo-router';
import { useEffect, useState } from 'react';

import { useStill } from '@/features/home/still';
import { TabBar } from '@/navigation/TabBar';
import { TabBarVisibilityProvider } from '@/navigation/TabBarVisibility';

/** Home has drawn itself by then. */
const GET_READY_MS = 1500;

/** Main tab navigator (PRD §9-B) with the custom hide-on-scroll tab bar. */
export default function TabsLayout() {
  // Search is built behind Home, so its first opening shows it at once. It searches only once it's opened.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), GET_READY_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <TabBarVisibilityProvider>
      <Tabs
        screenOptions={{ headerShown: false }}
        screenListeners={{
          state: ({ data: { state } }) =>
            useStill.getState().openTab(state.routes[state.index]?.name),
        }}
        tabBar={(props) => <TabBar {...props} />}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="search" options={{ lazy: !ready }} />
        <Tabs.Screen name="matches" />
        <Tabs.Screen name="inbox" />
        <Tabs.Screen name="profile" />
      </Tabs>
    </TabBarVisibilityProvider>
  );
}
