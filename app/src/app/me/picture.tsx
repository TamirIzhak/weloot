import { Redirect, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';

import { useAuth } from '@/features/auth/AuthProvider';
import { PictureScreen } from '@/features/profile/PictureScreen';

/** Profile → the picture (#232). */
export default function Picture() {
  const { t } = useTranslation();
  const auth = useAuth();
  if (auth.status !== 'signedIn' || auth.profile.status !== 'ready') return <Redirect href="/" />;
  return (
    <ScrollView className="flex-1 bg-bg" contentContainerClassName="px-4 py-4 pb-12">
      <Stack.Screen options={{ title: t('profile.picture.title') }} />
      <PictureScreen uid={auth.user.uid} profile={auth.profile.profile} />
    </ScrollView>
  );
}
