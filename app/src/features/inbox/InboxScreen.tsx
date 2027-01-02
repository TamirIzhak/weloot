import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, SectionList, View } from 'react-native';

import { Dot, EmptyState, Text, LoadingRows } from '@/components';
import { GameCover, type CoverGame } from '@/features/catalog/GameCovers';
import { useMyConversations, type Conversation } from '@/features/offers/offersApi';
import { openOffers, sidesFor } from '@/features/offers/stage';
import { Avatar } from '@/features/profile/Avatar';
import { usePublicProfile } from '@/features/profile/usePublicProfile';
import { currentLanguage, formatNumber, isolate } from '@/i18n';
import { useTabBarInset } from '@/navigation/TabBarVisibility';

import { actionFor, groupConversations } from './groups';
import { PerfectRow } from './PerfectRow';

/** Inbox (PRD §9-B4, #26): a row per person, grouped Needs action / Active deals / Chats, with unread counts. */
export function InboxScreen({ me }: { me: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const bottomInset = useTabBarInset();
  const conversations = useMyConversations(me);

  if (conversations === null) {
    return <LoadingRows picture="person" className="px-4 py-6" />;
  }
  if (conversations.length === 0) {
    return (
      <>
        <PerfectRow me={me} />
        <EmptyState
          title={t('inbox.emptyTitle')}
          body={t('inbox.emptyBody')}
          primaryAction={{ label: t('inbox.findGames'), onPress: () => router.push('/search') }}
          className="m-4"
          testID="inbox-empty"
        />
      </>
    );
  }
  return (
    <SectionList
      sections={groupConversations(conversations, me)}
      keyExtractor={(c) => c.id}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={<PerfectRow me={me} />}
      contentContainerStyle={{ paddingBottom: bottomInset }}
      renderSectionHeader={({ section }) => (
        <Text
          variant="label"
          tone="secondary"
          className="px-4 pb-1 pt-4"
          testID={`inbox-group-${section.group}`}
        >
          {t(`inbox.groups.${section.group}`)}
        </Text>
      )}
      renderItem={({ item }) => (
        <Row
          conversation={item}
          me={me}
          onPress={() => router.push({ pathname: '/conversations/[id]', params: { id: item.id } })}
        />
      )}
      testID="inbox"
    />
  );
}

/** Covers of open offers a row has room for. */
const PILE = 3;

function Row({
  conversation,
  me,
  onPress,
}: {
  conversation: Conversation;
  me: string;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const language = currentLanguage();
  const other = conversation.participants.find((p) => p !== me) ?? '';
  const profile = usePublicProfile(other);
  const name = profile.status === 'ready' ? profile.profile.username : t('chat.someone');
  const unread = conversation.unread[me] ?? 0;
  const action = actionFor(conversation, me);
  const offers = openOffers(conversation, me).filter((o) => o.stage !== 'rate');
  const games = offers.flatMap((o) => {
    const { give, get } = sidesFor(o, me);
    const game = get[0] ?? give[0];
    return game ? [{ ...game, key: o.id }] : [];
  });
  const shown: CoverGame[] =
    games.length > 0 || !conversation.game
      ? games.slice(0, PILE)
      : [{ key: conversation.game.listingId, ...conversation.game }];
  const more = games.length - PILE;
  const label = t('inbox.rowLabel', {
    name,
    games: shown.map((g) => g.gameTitle).join(', '),
    unread: formatNumber(unread, language),
  });
  const line = action
    ? t(
        action.count > 1 && action.stage === 'answer'
          ? 'inbox.line.answers'
          : `inbox.line.${action.stage}`,
        {
          count: action.count,
        },
      )
    : offers[0]?.stage === 'waiting'
      ? t('chat.stage.waitingFor', { name: isolate(name) })
      : conversation.lastMessagePreview ||
        t(offers[0] ? `chat.stage.${offers[0].stage}` : 'inbox.line.chat');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={action ? t('common.isNew', { label }) : label}
      onPress={onPress}
      className="flex-row items-center gap-3 px-4 py-3 active:bg-surface"
      testID={`inbox-row-${conversation.id}`}
    >
      <Avatar
        uid={other}
        profile={profile.status === 'ready' ? profile.profile : undefined}
        size={50}
      />
      <View className="flex-1 gap-0.5">
        <Text className={unread > 0 ? 'font-semibold' : 'font-medium'} numberOfLines={1}>
          {name}
        </Text>
        <Text variant="caption" tone={action ? 'accent' : 'muted'} numberOfLines={1}>
          {line}
        </Text>
      </View>
      <View className="flex-row items-center">
        {shown.map((game, i) => (
          <View key={game.key} style={i > 0 ? { marginStart: -20 } : undefined}>
            <GameCover game={game} width={38} />
          </View>
        ))}
        {more > 0 ? (
          <Text tone="accent" className="ms-1.5 font-display text-[16px]">
            {isolate(`+${more}`)}
          </Text>
        ) : null}
      </View>
      {unread > 0 ? (
        <View
          className="min-w-6 items-center rounded-chip bg-primary px-1.5 py-0.5"
          testID={`inbox-unread-${conversation.id}`}
        >
          <Text variant="caption" className="font-semibold text-on-primary">
            {formatNumber(unread, language)}
          </Text>
        </View>
      ) : action ? (
        <Dot testID={`inbox-new-${conversation.id}`} />
      ) : null}
    </Pressable>
  );
}
