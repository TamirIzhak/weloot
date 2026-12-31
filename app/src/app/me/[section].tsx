import { Redirect, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, ScrollView, View } from 'react-native';

import { ChestIcon, cn, Text, WantedIcon } from '@/components';
import { AlertsScreen } from '@/features/alerts/AlertsScreen';
import { useAuth } from '@/features/auth/AuthProvider';
import { LibraryScreen } from '@/features/library/LibraryScreen';
import { WantlistScreen } from '@/features/wantlist/WantlistScreen';
import { colors } from '@/theme/tokens';

const CHEST = require('../../../assets/images/chest.png') as number;
const TABS = ['wantlist', 'library'] as const;

/** What the user looks for and what they have, side by side (#226). */
function GameTabs({ open }: { open: (typeof TABS)[number] }) {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <View className="mb-4 flex-row gap-3" accessibilityRole="tablist">
      {TABS.map((tab) => {
        const selected = tab === open;
        const Icon = tab === 'library' ? ChestIcon : WantedIcon;
        return (
          <Pressable
            key={tab}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            // Changes this page, so Back leaves it at once.
            onPress={() => router.setParams({ section: tab })}
            className={cn(
              'min-h-12 flex-1 flex-row items-center justify-center gap-2 rounded-card border-2 px-2 active:opacity-80',
              selected ? 'border-primary bg-primary' : 'border-border',
            )}
            testID={`games-tab-${tab}`}
          >
            <Icon
              filled={selected}
              size={22}
              color={selected ? colors['on-primary'] : colors['text-secondary']}
            />
            <Text variant="subheading" className={selected ? 'text-on-primary' : undefined}>
              {t(`profile.games.${tab}`)}
            </Text>
          </Pressable>
        );
      })}
    </View>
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
  const auth = useAuth();
  const { section, manage } = useLocalSearchParams<{ section: string; manage?: string }>();
  if (auth.status !== 'signedIn') return <Redirect href="/" />;
  const { uid } = auth.user;
  const list = section === 'alerts' || section === 'library' ? section : 'wantlist';
  return (
    <ScrollView className="flex-1 bg-bg" contentContainerClassName="px-4 py-4 pb-12">
      <Stack.Screen
        options={
          list === 'alerts'
            ? { title: t('profile.games.alerts') }
            : { title: t('stash.title'), headerTitle: () => <StashTitle /> }
        }
      />
      {list === 'alerts' ? null : <GameTabs open={list} />}
      {list === 'alerts' ? (
        <AlertsScreen uid={uid} />
      ) : list === 'library' ? (
        <LibraryScreen uid={uid} managing={manage} />
      ) : (
        <WantlistScreen uid={uid} />
      )}
    </ScrollView>
  );
}
