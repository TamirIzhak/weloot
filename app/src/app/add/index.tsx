import { Redirect, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/features/auth/AuthProvider';
import { AddGamesScreen } from '@/features/library/AddGamesScreen';
import { colors } from '@/theme/tokens';

/** The plus: adds games to the library or to Wanted (`to`). */
export default function AddPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const auth = useAuth();
  const { to, from } = useLocalSearchParams<{ to?: string; from?: string }>();
  if (auth.status !== 'signedIn') return <Redirect href="/" />;
  return (
    <>
      <Stack.Screen
        options={{ title: t('addGames.title'), headerStyle: { backgroundColor: colors.header } }}
      />
      <AddGamesScreen
        uid={auth.user.uid}
        start={to === 'wantlist' ? 'wantlist' : 'library'}
        onDone={(newInLibrary) => {
          // From elsewhere, new games lead to where they're listed from.
          if (from !== 'stash' && newInLibrary > 0)
            router.replace({ pathname: '/me/[section]', params: { section: 'library' } });
          else if (router.canGoBack()) router.back();
          else router.replace('/');
        }}
      />
    </>
  );
}
