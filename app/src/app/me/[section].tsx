import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image, Keyboard, Pressable, ScrollView, View } from 'react-native';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PageTabs, SwipePages, Text } from '@/components';
import { AlertsScreen } from '@/features/alerts/AlertsScreen';
import { useAuth } from '@/features/auth/AuthProvider';
import type { StashList } from '@/features/library/AddGamesScreen';
import { useLibrary } from '@/features/library/libraryApi';
import { LibraryScreen, splitLibrary } from '@/features/library/LibraryScreen';
import { useMyListings } from '@/features/listings/myListings';
import { GrowingScroll } from '@/features/stash/GrowingScroll';
import { WantlistScreen } from '@/features/wantlist/WantlistScreen';
import { useWantlist } from '@/features/wantlist/wantlistApi';
import { currentLanguage, formatNumber } from '@/i18n';
import { StashBar } from '@/navigation/TabBar';
import { TAB_BAR_HEIGHT } from '@/navigation/TabBarVisibility';
import { colors } from '@/theme/tokens';

const CHEST = require('../../../assets/images/chest.png') as number;
const TABS = ['wantlist', 'library'] as const;

/** What the user looks for and what they have, side by side (#226). */
function GameTabs({ uid, open, at }: { uid: string; open: StashList; at: SharedValue<number> }) {
  const { t } = useTranslation();
  const router = useRouter();
  const wants = useWantlist(uid);
  const library = useLibrary(uid);
  const mine = useMyListings(uid);
  const have =
    library.status === 'ready' && mine.status === 'ready'
      ? splitLibrary(library.games, mine.listings)
      : null;
  const counts = {
    wantlist: wants.status === 'ready' ? wants.items.length : null,
    library: have && have.live.length + have.unlisted.length,
  };
  const named = (key: StashList) => {
    const list = t(`profile.games.${key}`);
    const n = counts[key];
    return n ? t('stash.count', { list, n: formatNumber(n, currentLanguage()) }) : list;
  };
  return (
    <PageTabs
      tabs={TABS.map((key) => ({
        key,
        label: named(key),
        sign: key === 'wantlist' ? 'wanted' : 'library',
      }))}
      open={open}
      at={at}
      compact
      // Changes this page, so Back leaves it at once.
      onOpen={(section) => router.setParams({ section })}
      testID="games-tab"
    />
  );
}

/** The chest and its name. */
function StashTitle() {
  const { t } = useTranslation();
  return (
    <View className="flex-row items-center gap-2">
      <Image source={CHEST} style={{ width: 34, height: 34 }} accessible={false} />
      <Text variant="heading">{t('stash.title')}</Text>
    </View>
  );
}

/** The stash: Wanted (#20) and My library (#181) on one page. Also Alerts (#49), from the Profile tab. */
export default function MySection() {
  const { t } = useTranslation();
  const router = useRouter();
  const auth = useAuth();
  const inset = useSafeAreaInsets().bottom + TAB_BAR_HEIGHT + 32;
  const { section, manage, offer } = useLocalSearchParams<{
    section: string;
    manage?: string;
    offer?: string;
  }>();
  const list = section === 'library' ? 'library' : 'wantlist';
  const at = useSharedValue(TABS.indexOf(list));
  if (auth.status !== 'signedIn') return <Redirect href="/" />;
  const { uid } = auth.user;
  if (section === 'alerts')
    return (
      <ScrollView className="flex-1 bg-bg" contentContainerClassName="px-4 py-4 pb-12">
        <Stack.Screen options={{ title: t('profile.games.alerts') }} />
        <AlertsScreen uid={uid} />
      </ScrollView>
    );
  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen
        options={{
          title: t('stash.title'),
          headerTitle: () => <StashTitle />,
          headerStyle: { backgroundColor: colors.header },
        }}
      />
      <View className="rounded-b-3xl bg-header px-4 pb-4">
        <GameTabs uid={uid} open={list} at={at} />
      </View>
      <SwipePages
        keys={TABS}
        value={list}
        onChange={(next) => {
          Keyboard.dismiss();
          router.setParams({ section: next });
        }}
        at={at}
        renderPage={(page) => (
          <GrowingScroll
            className="flex-1"
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentContainerClassName="px-4 pt-4"
            // The last game scrolls clear of the plus.
            contentContainerStyle={{ paddingBottom: inset + 60 }}
          >
            {(limit) =>
              page === 'library' ? (
                <LibraryScreen
                  uid={uid}
                  managing={manage}
                  offering={offer}
                  onOffered={() => router.setParams({ offer: undefined })}
                  open={list === 'library'}
                  limit={limit}
                />
              ) : (
                <WantlistScreen uid={uid} limit={limit} />
              )
            }
          </GrowingScroll>
        )}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('tabs.add')}
        onPress={() => router.push({ pathname: '/add', params: { to: list, from: 'stash' } })}
        className="absolute end-4 h-[52px] w-[52px] items-center justify-center rounded-[17px] bg-primary active:bg-primary-pressed"
        style={{ bottom: inset - 16, elevation: 6 }}
        testID="stash-add"
      >
        <Ionicons name="add" size={36} color={colors['on-primary']} />
      </Pressable>
      <StashBar />
    </View>
  );
}
