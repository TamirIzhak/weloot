import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { ActionSheet, ErrorState, LoadingPerson, Text, type Sheet } from '@/components';
import { DensityToggle, ListingGrid } from '@/features/listings/grid/ListingGrid';
import { LoadingGrid } from '@/features/listings/grid/LoadingGrid';
import { useBrowsingLocation } from '@/features/location/browsingLocation';
import { usePersonMenu } from '@/features/safety/usePersonMenu';
import { toTile } from '@/features/search/searchFilters';
import { useListingSearch } from '@/features/search/useListingSearch';
import { useViewer } from '@/features/search/useViewer';
import { useWantButton } from '@/features/wantlist/useWantButton';
import { currentLanguage, isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { Avatar } from './Avatar';
import { PersonFacts } from './PersonFacts';
import { usePublicProfile } from './usePublicProfile';

/**
 * Anyone's page (owner, 2027-01-01): their picture, trust signals and every game they have listed, a page of them at a
 * time however many there are. Only what's public anyway. What they look for isn't here: that's theirs alone.
 */
export function PersonScreen({ uid }: { uid: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const viewer = useViewer();
  const state = usePublicProfile(uid);
  const profile = state.status === 'ready' ? state.profile : undefined;
  const isMe = viewer.uid === uid;
  const isBlocked = !isMe && viewer.excludedUserIds.includes(uid);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const name = isolate(profile?.username ?? t('chat.someone'));
  const { openMenu } = usePersonMenu(uid, name, isBlocked, setSheet);

  const facts = profile ? (
    <View className="items-center gap-3 pb-2 pt-4" testID="person-header">
      <Avatar uid={uid} profile={profile} size={96} />
      <PersonFacts profile={profile} />
    </View>
  ) : (
    <LoadingPerson />
  );
  return (
    <View className="flex-1 bg-bg">
      <Stack.Screen
        options={{
          title: '',
          // A guest can't report or block: both need an account.
          ...(viewer.uid && !isMe && profile && !profile.deletedAt
            ? {
                headerRight: () => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('chat.more')}
                    onPress={openMenu}
                    hitSlop={12}
                    className="h-11 w-11 items-center justify-center"
                    testID="person-menu"
                  >
                    <Ionicons name="ellipsis-vertical" size={22} color={colors['text-primary']} />
                  </Pressable>
                ),
              }
            : {}),
        }}
      />
      {state.status === 'missing' || state.status === 'error' ? (
        <ErrorState title={t('person.unavailable')} className="m-4" testID="person-missing" />
      ) : isBlocked ? (
        facts
      ) : (
        <Games
          uid={uid}
          header={facts}
          withWanted={!isMe}
          onOpen={(id) => router.push({ pathname: '/listings/[id]', params: { id } })}
        />
      )}
      <ActionSheet sheet={sheet} onClose={() => setSheet(null)} />
    </View>
  );
}

function Games({
  uid,
  header,
  withWanted,
  onOpen,
}: {
  uid: string;
  header: React.ReactElement;
  withWanted: boolean;
  onOpen: (id: string) => void;
}) {
  const { t } = useTranslation();
  const language = currentLanguage();
  const browsing = useBrowsingLocation((s) => s.location);
  const wantButton = useWantButton();
  const search = useListingSearch({
    query: '',
    filters: { userIds: [uid] },
    area: browsing ? { lat: browsing.lat, lng: browsing.lng, radiusKm: null } : null,
  });
  if (search.status === 'loading')
    return (
      <>
        {header}
        <LoadingGrid />
      </>
    );
  if (search.status !== 'ready')
    return (
      <>
        {header}
        <ErrorState title={t('search.error')} className="m-4" />
      </>
    );
  const items = search.hits.map((hit) => toTile(hit, browsing, language));
  return (
    <ListingGrid
      items={items}
      header={
        <>
          {header}
          {items.length > 0 ? (
            <DensityToggle />
          ) : (
            <Text tone="secondary" className="pt-6 text-center" testID="person-no-games">
              {t('person.noGames')}
            </Text>
          )}
        </>
      }
      onPressItem={(item) => onOpen(item.id)}
      {...(withWanted ? { renderAccessory: wantButton } : {})}
      {...(search.hasMore ? { onEndReached: search.loadMore } : {})}
      {...(search.loadingMore
        ? {
            ListFooterComponent: (
              <ActivityIndicator color={colors.primary} style={{ paddingVertical: 16 }} />
            ),
          }
        : {})}
      bottomInset={32}
      testID="person-games"
    />
  );
}
