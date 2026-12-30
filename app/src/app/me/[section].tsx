import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';

import { AlertsScreen } from '@/features/alerts/AlertsScreen';
import { useAuth } from '@/features/auth/AuthProvider';
import { LibraryScreen } from '@/features/library/LibraryScreen';
import { WantlistScreen } from '@/features/wantlist/WantlistScreen';

const TITLES = {
  alerts: 'profile.games.alerts',
  library: 'profile.games.library',
  wantlist: 'profile.games.wantlist',
} as const;

/** The user's lists from the Profile tab: Want list (#20), Library (#181) and Alerts (#49). */
export default function MySection() {
  const { t } = useTranslation();
  const auth = useAuth();
  const { section } = useLocalSearchParams<{ section: string }>();
  if (auth.status !== 'signedIn') return <Redirect href="/" />;
  const { uid } = auth.user;
  const list = section === 'alerts' || section === 'library' ? section : 'wantlist';
  return (
    <ScrollView className="flex-1 bg-bg" contentContainerClassName="px-4 py-4 pb-12">
      <Stack.Screen options={{ title: t(TITLES[list]) }} />
      {list === 'alerts' ? (
        <AlertsScreen uid={uid} />
      ) : list === 'library' ? (
        <LibraryScreen uid={uid} />
      ) : (
        <WantlistScreen uid={uid} />
      )}
    </ScrollView>
  );
}
