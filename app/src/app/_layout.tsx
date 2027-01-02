import '../../global.css';
// i18n must initialize before any screen renders text.
import '@/i18n';

import { Handjet_700Bold } from '@expo-google-fonts/handjet';
import {
  IBMPlexSansHebrew_400Regular,
  IBMPlexSansHebrew_500Medium,
  IBMPlexSansHebrew_700Bold,
  useFonts,
} from '@expo-google-fonts/ibm-plex-sans-hebrew';
import { DarkTheme, ThemeProvider, type Theme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { Stack } from 'expo-router/stack';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ToastProvider } from '@/components';
import { AuthProvider, useAuth } from '@/features/auth/AuthProvider';
import { ResumeSignIn } from '@/features/auth/resumeSignIn';
import { Splash } from '@/features/auth/Splash';
import { initMonitoring } from '@/features/monitoring/crash';
import { MonitoringBridge } from '@/features/monitoring/MonitoringBridge';
import { PushBridge } from '@/features/notifications/PushBridge';
import { initFirebase } from '@/lib/firebase';
import { freshImages } from '@/lib/freshImages';
import { LeaveGuard } from '@/navigation/LeaveGuard';
import { colors, fontFamily } from '@/theme/tokens';

export { AppErrorBoundary as ErrorBoundary } from '@/components';

// Connect to the local emulators (dev only) before any screen touches Firebase.
initFirebase();

// Keep the splash screen up until the fonts and pictures are ready, so text never flashes in a fallback font.
void SplashScreen.preventAutoHideAsync();

const navigationTheme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.primary,
    background: colors.bg,
    card: colors.surface,
    text: colors['text-primary'],
    border: colors.border,
    notification: colors.accent,
  },
};

const withHeader = {
  headerShown: true,
  headerStyle: { backgroundColor: colors.bg },
  headerTintColor: colors['text-primary'],
  headerTitleStyle: { fontFamily: fontFamily.display, fontSize: 26 },
  headerShadowVisible: false,
} as const;

/**
 * Guest-first navigation (PRD W1): everyone lands on the tabs. Protected actions open the `sign-in` modal
 * through `useRequireAuth`; nothing is locked at the app level.
 */
// Crash reporting is on from the first frame (off in development builds).
initMonitoring();

function RootNavigator() {
  const auth = useAuth();
  if (auth.status === 'loading') return <Splash />;
  return (
    <>
      <PushBridge />
      <ResumeSignIn />
      <MonitoringBridge />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="sign-in" options={{ presentation: 'modal' }} />
        <Stack.Screen name="location" options={{ presentation: 'modal' }} />
        {/* Pushed screens with a header and back button (titles set by each screen). */}
        <Stack.Screen name="settings/index" options={withHeader} />
        <Stack.Screen name="settings/addresses" options={withHeader} />
        <Stack.Screen name="settings/delete-account" options={withHeader} />
        <Stack.Screen name="settings/blocked" options={withHeader} />
        <Stack.Screen name="settings/feedback" options={withHeader} />
        <Stack.Screen name="report" options={withHeader} />
        <Stack.Screen
          name="me/[section]"
          // The stash is in the tab bar: it opens like a tab. Alerts slide in, as other pages do.
          options={({ route }) => ({
            ...withHeader,
            animation:
              (route.params as { section?: string } | undefined)?.section === 'alerts'
                ? 'default'
                : 'none',
          })}
        />
        <Stack.Screen name="me/picture" options={withHeader} />
        <Stack.Screen name="add/index" options={withHeader} />
        <Stack.Screen
          name="add/publish"
          options={{
            presentation: 'transparentModal',
            animation: 'fade',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        <Stack.Screen name="add/details" options={withHeader} />
        <Stack.Screen name="add/done" options={{ gestureEnabled: false }} />
        <Stack.Screen name="feed/[kind]" options={withHeader} />
        <Stack.Screen name="copies/[id]" options={withHeader} />
        <Stack.Screen name="people/[id]" options={withHeader} />
        <Stack.Screen name="listings/[id]/index" options={withHeader} />
        <Stack.Screen name="listings/[id]/map" options={withHeader} />
        <Stack.Screen name="listings/[id]/edit" options={withHeader} />
        <Stack.Screen name="listings/[id]/photos" options={withHeader} />
        <Stack.Screen name="listings/[id]/report" options={withHeader} />
        <Stack.Screen name="listings/[id]/ask" options={withHeader} />
        <Stack.Screen name="offer/[listingId]" options={withHeader} />
        <Stack.Screen name="offer/in/[conversationId]" options={withHeader} />
        <Stack.Screen name="swap/[listingId]" options={withHeader} />
        <Stack.Screen name="add/quick" options={withHeader} />
        <Stack.Screen name="conversations/[id]" options={withHeader} />
        <Stack.Screen name="addresses/new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="addresses/[id]" options={{ presentation: 'modal' }} />
        {/* OAuth redirects land here for a moment and step back (OAuthRedirect). */}
        <Stack.Screen
          name="auth/[provider]"
          options={{ presentation: 'transparentModal', animation: 'none' }}
        />
        <Stack.Screen
          name="authorize"
          options={{ presentation: 'transparentModal', animation: 'none' }}
        />
      </Stack>
      {/* Last: its message stands over everything. */}
      <LeaveGuard />
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Handjet_700Bold,
    IBMPlexSansHebrew_400Regular,
    IBMPlexSansHebrew_500Medium,
    IBMPlexSansHebrew_700Bold,
  });
  const [fresh, setFresh] = useState(false);
  const ready = fresh && (fontsLoaded || fontError !== null);

  // Once the app is on screen: emptying the store needs that.
  useEffect(() => {
    void freshImages().then(() => setFresh(true));
  }, []);

  useEffect(() => {
    if (fontError)
      console.warn('[fonts] The app fonts failed to load; using the system font.', fontError);
    if (ready) void SplashScreen.hideAsync();
  }, [ready, fontError]);

  if (!ready) return null;

  return (
    // Swipes and pinches work only inside this one.
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={navigationTheme}>
        <ToastProvider>
          <StatusBar style="light" />
          <AuthProvider>
            <RootNavigator />
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
