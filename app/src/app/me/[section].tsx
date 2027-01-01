import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PageTabs, SwipePages, Text } from '@/components';
import { AlertsScreen } from '@/features/alerts/AlertsScreen';
import { useAuth } from '@/features/auth/AuthProvider';
import type { StashList } from '@/features/library/AddGamesScreen';
import { LibraryScreen } from '@/features/library/LibraryScreen';
import { useStashCounts } from '@/features/library/useStashCounts';
import { WantlistScreen } from '@/features/wantlist/WantlistScreen';
import { currentLanguage, formatNumber } from '@/i18n';
import { StashBar } from '@/navigation/TabBar';
import { TAB_BAR_HEIGHT } from '@/navigation/TabBarVisibility';
import { colors } from '@/theme/tokens';

const CHEST = require('../../../assets/images/chest.png') as number;
const TABS = ['wantlist', 'library'] as const;

/** What the user looks for and what they have, side by side (#226), with how many. */
function GameTabs({ open, uid, at }: { open: StashList; uid: string; at: SharedValue<number> }) {
  const { t } = useTranslation();
  const router = useRouter();
  const counts = useStashCounts(uid);
  return (
    <PageTabs
      tabs={TABS.map((key) => {
        const name = t(`profile.games.${key}`);
        const count = counts[key];
        return {
          key,
          label:
            count === null
              ? name
              : t('stash.count', { list: name, n: formatNumber(count, currentLanguage()) }),
        };
      })}
      open={open}
      at={at}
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
  const { section, manage } = useLocalSearchParams<{ section: string; manage?: string }>();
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
        <GameTabs open={list} uid={uid} at={at} />
      </View>
      <SwipePages
        keys={TABS}
        value={list}
        onChange={(next) => router.setParams({ section: next })}
        at={at}
        renderPage={(page) => (
          <ScrollView
            className="flex-1"
            contentContainerClassName="px-4 pt-4"
            // The last game scrolls clear of the plus.
            contentContainerStyle={{ paddingBottom: inset + 60 }}
          >
            {page === 'library' ? (
              <LibraryScreen uid={uid} managing={manage} open={list === 'library'} />
            ) : (
              <WantlistScreen uid={uid} />
            )}
          </ScrollView>
        )}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('tabs.add')}
        onPress={() => router.push({ pathname: '/add', params: { to: list, from: 'stash' } })}
        className="absolute end-4 h-[60px] w-[60px] items-center justify-center rounded-[20px] bg-primary active:bg-primary-pressed"
        style={{ bottom: inset - 16, elevation: 6 }}
        testID="stash-add"
      >
        <Ionicons name="add" size={36} color={colors['on-primary']} />
      </Pressable>
      <StashBar />
    </View>
  );
}
