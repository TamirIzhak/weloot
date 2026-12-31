import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  isProgramFile,
  MESSAGE_FILE_MAX_BYTES,
  MESSAGE_PHOTOS_MAX,
  MESSAGE_TEXT_MAX,
  messageTargetId,
  PLATFORMS,
} from '@weloot/shared';

import {
  ActionSheet,
  Button,
  Card,
  cn,
  ConsoleName,
  EmptyState,
  KeyboardView,
  Text,
  useKeyboardSpace,
  useToast,
  type Sheet,
} from '@/components';
import { coverUrl } from '@/features/catalog/igdbImages';
import { preparePhoto } from '@/features/listings/photos';
import { pickPhotos, type PhotoSource } from '@/features/listings/pickPhotos';
import { useListing } from '@/features/listings/useListing';
import {
  markConversationRead,
  OfferError,
  sendMessage,
  useConversation,
  type Conversation,
  type Offer,
} from '@/features/offers/offersApi';
import { useUserSettings } from '@/features/profile/settingsApi';
import { Avatar } from '@/features/profile/Avatar';
import { usePublicProfile } from '@/features/profile/usePublicProfile';
import { setBlocked } from '@/features/safety/blockApi';
import { actionFor } from '@/features/inbox/groups';
import { useNews, waitingKey } from '@/features/news/news';
import { currentLanguage, formatDate, formatTime, isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { clearNotifications } from '../../../modules/tray';
import { useMessages, useOffers, type Message } from './chatApi';
import { FileToSend, MessageFile } from './ChatFile';
import { pickFile, uploadChatFile, type PickedFile } from './pickChatFile';
import { MessagePhotos, PhotosToSend } from './ChatPhotos';
import { uploadChatPhotos } from './uploadChatPhotos';
import { DealPanel } from './DealPanel';
import { OfferCard } from './OfferCard';

/**
 * A conversation (PRD W5, #25): live messages, offer cards with their actions, system messages in the reader's
 * language, the safety tips card and the deal header. Messages and offers go through Cloud Functions.
 */
export function ConversationScreen({ conversationId, me }: { conversationId: string; me: string }) {
  const { t } = useTranslation();
  const conversation = useConversation(conversationId);
  if (conversation === 'loading') {
    return <ActivityIndicator color={colors.primary} style={{ marginTop: 48 }} />;
  }
  if (!conversation) {
    return (
      <EmptyState
        title={t('chat.notFound')}
        body={t('chat.notFoundBody')}
        className="m-4"
        testID="chat-not-found"
      />
    );
  }
  return <Chat conversation={conversation} me={me} />;
}

function Chat({ conversation, me }: { conversation: Conversation; me: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const them = conversation.participants.find((p) => p !== me) ?? '';
  const profile = usePublicProfile(them);
  const theirName = profile.status === 'ready' ? profile.profile.username : t('chat.someone');
  const names = { me: t('chat.you'), them: theirName };
  const messages = useMessages(conversation.id);
  const offers = useOffers(conversation.id);
  const [text, setText] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [file, setFile] = useState<PickedFile | null>(null);
  const [sending, setSending] = useState(false);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const keyboard = useKeyboardSpace();
  const insets = useSafeAreaInsets();
  // Clear of the phone's navigation bar, or close to the keyboard while it's open.
  const barPadding = keyboard > 0 ? 12 : Math.max(12, insets.bottom + 8);
  const unread = conversation.unread[me] ?? 0;
  const mySettings = useUserSettings(me);
  const blockedByMe = mySettings.status === 'ready' ? mySettings.settings.blockedUserIds : [];

  // Reading the chat clears my unread count (and again when new messages arrive while it's open).
  useEffect(() => {
    if (unread > 0)
      markConversationRead({ conversationId: conversation.id }).catch(() => undefined);
  }, [conversation.id, unread]);

  // Read here, so its notification goes too: also one that came while the app was closed.
  useEffect(() => clearNotifications(conversation.id), [conversation.id, unread]);

  // Whatever waits for me here, I've seen it.
  const action = actionFor(conversation, me);
  const { ready: newsReady, noticeWaiting } = useNews();
  useEffect(() => {
    if (newsReady && action) noticeWaiting(me, waitingKey(conversation.id, action));
  }, [newsReady, noticeWaiting, me, conversation.id, action]);

  const openComposer = (counter?: Offer) =>
    router.push({
      pathname: '/offer/[listingId]',
      params: {
        listingId: conversation.listingId,
        conversationId: conversation.id,
        ...(counter ? { counter: counter.id } : {}),
      },
    });

  const nothingToSend = text.trim() === '' && photos.length === 0 && !file;
  const send = async () => {
    const body = text.trim();
    if (nothingToSend) return;
    setSending(true);
    try {
      const photoIds =
        photos.length > 0 ? await uploadChatPhotos(conversation.id, me, photos) : undefined;
      const fileId = file ? await uploadChatFile(conversation.id, me, file) : undefined;
      await sendMessage({
        conversationId: conversation.id,
        ...(body ? { text: body } : {}),
        ...(photoIds ? { photoIds } : {}),
        ...(file && fileId ? { file: { id: fileId, name: file.name } } : {}),
      });
      setText('');
      setPhotos([]);
      setFile(null);
    } catch (error) {
      const reason = error instanceof OfferError ? error.reason : 'unknown';
      const key =
        reason === 'blocked'
          ? 'offers.errors.blocked'
          : reason === 'rateLimited'
            ? 'offers.errors.rateLimited'
            : 'offers.errors.failed';
      toast.show(t(key), 'error');
    } finally {
      setSending(false);
    }
  };

  const addPhotos = async (source: PhotoSource) => {
    try {
      const assets = await pickPhotos(source, MESSAGE_PHOTOS_MAX - photos.length);
      if (!assets) {
        toast.show(t('listings.photos.permissionDenied'), 'error');
        return;
      }
      const prepared = await Promise.all(
        assets.map((asset) => preparePhoto(asset.uri, asset.width, asset.height)),
      );
      setPhotos((current) => [...current, ...prepared].slice(0, MESSAGE_PHOTOS_MAX));
    } catch {
      toast.show(t('listings.photos.prepareFailed'), 'error');
    }
  };
  const addFile = async () => {
    try {
      const picked = await pickFile();
      if (!picked) return;
      if (isProgramFile(picked.name)) {
        toast.show(t('chat.files.program'), 'error');
        return;
      }
      if (picked.size > MESSAGE_FILE_MAX_BYTES) {
        toast.show(t('chat.files.tooBig'), 'error');
        return;
      }
      setFile(picked);
    } catch {
      toast.show(t('chat.files.failed'), 'error');
    }
  };
  const photosFull = photos.length >= MESSAGE_PHOTOS_MAX;
  const photoActions: Sheet['actions'] = [
    {
      label: t('listings.photos.camera'),
      icon: 'camera-outline',
      onPress: () => void addPhotos('camera'),
      testID: 'chat-photos-camera',
    },
    {
      label: t('listings.photos.library'),
      icon: 'images-outline',
      onPress: () => void addPhotos('library'),
      testID: 'chat-photos-library',
    },
  ];
  const openAttachMenu = () =>
    setSheet({
      title: t('chat.attach'),
      actions: [
        ...(photosFull ? [] : photoActions),
        {
          label: t('chat.files.pick'),
          icon: 'document-outline',
          onPress: () => void addFile(),
          testID: 'chat-attach-file',
        },
      ],
    });

  const dealOn =
    conversation.deal?.status === 'agreed' || conversation.deal?.status === 'awaiting_confirmation';
  const iBlocked = blockedByMe.includes(them);

  const report = (targetType: 'user' | 'message', targetId: string, quote?: string) =>
    router.push({
      pathname: '/report',
      params: { targetType, targetId, name: theirName, ...(quote ? { quote } : {}) },
    });
  const toggleBlock = () =>
    setBlocked(them, !iBlocked).then(
      () =>
        toast.show(
          t(iBlocked ? 'safety.block.unblocked' : 'safety.block.blocked', { name: theirName }),
          'success',
        ),
      () => toast.show(t('offers.errors.failed'), 'error'),
    );
  const confirmBlock = () =>
    setSheet({
      title: t('safety.block.confirmTitle', { name: theirName }),
      body: t('safety.block.confirmBody'),
      actions: [
        {
          label: t('safety.block.block'),
          icon: 'ban-outline',
          danger: true,
          onPress: () => void toggleBlock(),
          testID: 'chat-block-confirm',
        },
      ],
    });
  const openMenu = () =>
    setSheet({
      title: theirName,
      actions: [
        {
          label: t('safety.report.user'),
          icon: 'flag-outline',
          onPress: () => report('user', them),
          testID: 'chat-report',
        },
        {
          label: t(iBlocked ? 'safety.block.unblock' : 'safety.block.block'),
          icon: 'ban-outline',
          danger: !iBlocked,
          onPress: iBlocked ? () => void toggleBlock() : confirmBlock,
          testID: 'chat-block',
        },
      ],
    });
  const openMessageMenu = (message: Message) =>
    setSheet({
      title: t('safety.report.messageTitle'),
      ...(message.text ? { body: message.text } : {}),
      actions: [
        {
          label: t('safety.report.message'),
          icon: 'flag-outline',
          danger: true,
          onPress: () =>
            report('message', messageTargetId(conversation.id, message.id), message.text),
          testID: 'chat-report-message',
        },
      ],
    });

  const listing = useListing(conversation.listingId);
  const available = listing.status === 'ready' && listing.listing.status === 'active';
  const iWroteYet = messages?.some((m) => m.type === 'text' && m.senderId === me) ?? true;

  return (
    <KeyboardView>
      <Stack.Screen
        options={{
          title: theirName,
          headerTitle: () => (
            <View className="flex-row items-center gap-2.5">
              <Avatar
                uid={them}
                profile={profile.status === 'ready' ? profile.profile : undefined}
                size={36}
              />
              <Text variant="heading" numberOfLines={1} className="shrink">
                {theirName}
              </Text>
            </View>
          ),
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('chat.more')}
              onPress={openMenu}
              hitSlop={12}
              className="h-11 w-11 items-center justify-center"
              testID="chat-menu"
            >
              <Ionicons name="ellipsis-vertical" size={22} color={colors['text-primary']} />
            </Pressable>
          ),
        }}
      />
      <GameStrip
        title={conversation.listingTitle ?? t('inbox.aGame')}
        coverImageId={conversation.listingCoverImageId}
        platform={
          listing.status === 'ready' ? PLATFORMS[listing.listing.platform].label : undefined
        }
        onOpen={() =>
          router.push({ pathname: '/listings/[id]', params: { id: conversation.listingId } })
        }
        // One deal at a time: while it's on, its panel is below. A game that's gone takes no offers.
        onOffer={dealOn || iBlocked || !available ? undefined : () => openComposer()}
      />
      {conversation.deal ? (
        <DealPanel conversation={conversation} offers={offers} me={me} names={names} />
      ) : null}
      {messages === null ? (
        <View className="flex-1">
          <ActivityIndicator color={colors.primary} style={{ marginTop: 48 }} />
        </View>
      ) : (
        <FlatList
          inverted
          className="flex-1"
          data={messages}
          keyExtractor={(m) => m.id}
          keyboardShouldPersistTaps="handled"
          contentContainerClassName="gap-2 px-4 py-3"
          // The list is upside down, so its footer is the start of the conversation.
          ListFooterComponent={
            <Text variant="caption" tone="muted" className="px-6 py-3 text-center">
              {t('chat.start', { name: isolate(theirName) })}
            </Text>
          }
          renderItem={({ item, index }) => (
            <View className="gap-2">
              {startsDay(item, messages[index + 1]) ? (
                <Text variant="caption" tone="muted" className="self-center py-1">
                  {formatDate(item.createdAt.toMillis(), currentLanguage())}
                </Text>
              ) : null}
              <MessageRow
                message={item}
                me={me}
                offer={item.offerId ? offers.get(item.offerId) : undefined}
                latestOfferId={conversation.currentOfferId}
                conversationId={conversation.id}
                names={names}
                onCounter={openComposer}
                onMenu={openMessageMenu}
              />
            </View>
          )}
          testID="chat-messages"
        />
      )}
      {iBlocked ? (
        <View
          className="flex-row items-center gap-3 border-t-[3px] border-border bg-surface px-4 pt-3"
          style={{ paddingBottom: barPadding }}
          testID="chat-blocked"
        >
          <Text tone="secondary" className="flex-1">
            {t('safety.block.youBlocked', { name: theirName })}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void toggleBlock()}
            hitSlop={12}
            testID="chat-unblock"
          >
            <Text tone="accent" className="font-medium">
              {t('safety.block.unblock')}
            </Text>
          </Pressable>
        </View>
      ) : (
        <View
          className="gap-3 border-t-[3px] border-border bg-surface pt-3"
          style={{ paddingBottom: barPadding }}
        >
          {photos.length > 0 ? (
            <PhotosToSend
              uris={photos}
              sending={sending}
              onRemove={(uri) => setPhotos(photos.filter((photo) => photo !== uri))}
            />
          ) : null}
          {file ? (
            <FileToSend file={file} sending={sending} onRemove={() => setFile(null)} />
          ) : null}
          {iWroteYet || text !== '' || photos.length > 0 || file ? null : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerClassName="gap-2 px-3"
              testID="chat-questions"
            >
              {QUESTIONS.map((question) => (
                <Pressable
                  key={question}
                  accessibilityRole="button"
                  onPress={() => setText(t(`chat.questions.${question}`))}
                  className="min-h-11 justify-center rounded-button border-[3px] border-border px-3 active:bg-surface-raised"
                  testID={`chat-question-${question}`}
                >
                  <Text>{t(`chat.questions.${question}`)}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
          <View className="flex-row items-end gap-2 px-3">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('chat.attach')}
              onPress={openAttachMenu}
              disabled={sending}
              className={cn(
                'h-12 w-12 items-center justify-center rounded-button border-[3px] border-border active:bg-surface-raised',
                sending && 'opacity-40',
              )}
              testID="chat-attach"
            >
              <Ionicons name="attach" size={24} color={colors.primary} />
            </Pressable>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={t('chat.placeholder')}
              placeholderTextColor={colors['text-secondary']}
              selectionColor={colors.primary}
              multiline
              maxLength={MESSAGE_TEXT_MAX}
              accessibilityLabel={t('chat.placeholder')}
              className="max-h-32 min-h-12 flex-1 rounded-button border-[3px] border-border bg-bg px-3 py-2.5 font-sans text-[16px] text-text-primary"
              testID="chat-input"
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('chat.send')}
              onPress={() => void send()}
              disabled={sending || nothingToSend}
              className={cn(
                'h-12 w-12 items-center justify-center rounded-button bg-primary',
                (sending || nothingToSend) && 'opacity-40',
              )}
              testID="chat-send"
            >
              {/* The send arrow points the reading direction. */}
              <Ionicons
                name="send"
                size={20}
                color={colors['on-primary']}
                style={{ transform: [{ scaleX: currentLanguage() === 'he' ? -1 : 1 }] }}
              />
            </Pressable>
          </View>
        </View>
      )}
      <ActionSheet sheet={sheet} onClose={() => setSheet(null)} />
    </KeyboardView>
  );
}

/** Ready-made first questions: tapping one writes it in the message box, to send or change. */
const QUESTIONS = ['available', 'where', 'when'] as const;

/** Whether a message is the first of its day (`older` is the one before it). */
function startsDay(message: Message, older: Message | undefined): boolean {
  const day = (m: Message) => new Date(m.createdAt.toMillis()).toDateString();
  return !older || day(message) !== day(older);
}

/** What the chat is about: the game, which opens its page, and the way to make an offer for it. */
function GameStrip({
  title,
  coverImageId,
  platform,
  onOpen,
  onOffer,
}: {
  title: string;
  coverImageId: string | undefined;
  platform: string | undefined;
  onOpen: () => void;
  onOffer: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  return (
    <View className="flex-row items-center gap-3 border-b-[3px] border-border bg-surface px-4 py-2">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('chat.openGame', { title })}
        onPress={onOpen}
        className="flex-1 flex-row items-center gap-3 active:opacity-80"
        testID="chat-game"
      >
        <View className="h-14 w-10 overflow-hidden rounded-button bg-surface-raised">
          {coverImageId ? (
            <Image
              source={coverUrl(coverImageId, 'cover_small')}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
            />
          ) : null}
        </View>
        <View className="flex-1">
          <Text className="font-medium" numberOfLines={2}>
            {title}
          </Text>
          {platform ? <ConsoleName label={platform} /> : null}
        </View>
      </Pressable>
      {onOffer ? (
        <Button label={t('chat.makeOffer')} onPress={onOffer} testID="chat-offer" />
      ) : null}
    </View>
  );
}

/** The safety tips card (PRD W6), shown once when a deal is agreed. */
const SAFETY_TIPS = ['public', 'check', 'bit', 'prepay', 'report'] as const;

function MessageRow({
  message,
  me,
  offer,
  latestOfferId,
  conversationId,
  names,
  onCounter,
  onMenu,
}: {
  message: Message;
  me: string;
  offer: Offer | undefined;
  latestOfferId: string | undefined;
  conversationId: string;
  names: { me: string; them: string };
  onCounter: (offer: Offer) => void;
  onMenu: (message: Message) => void;
}) {
  const { t } = useTranslation();
  if (message.type === 'offer') {
    return offer ? (
      <OfferCard
        offer={offer}
        me={me}
        latest={offer.id === latestOfferId}
        conversationId={conversationId}
        names={names}
        onCounter={onCounter}
      />
    ) : null;
  }
  if (message.type === 'safety_tips') {
    return (
      <Card className="gap-1.5 border border-accent/40 p-3" testID="safety-tips">
        <Text className="font-medium">{t('chat.safety.title')}</Text>
        {SAFETY_TIPS.map((tip) => (
          <Text key={tip} variant="caption" tone="secondary">
            {t(`chat.safety.${tip}`)}
          </Text>
        ))}
      </Card>
    );
  }
  if (message.type === 'system') {
    const key = message.event ? `chat.system.${message.event}` : 'chat.system.unknown';
    return (
      <Text
        variant="caption"
        tone="muted"
        className="self-center px-6 py-1 text-center"
        testID={`system-${message.event}`}
      >
        {t(key, { defaultValue: t('chat.system.unknown') })}
      </Text>
    );
  }
  const mine = message.senderId === me;
  // Long-press someone else's message to report it (PRD W9).
  const onLongPress = mine ? undefined : () => onMenu(message);
  return (
    <Pressable
      onLongPress={onLongPress}
      accessibilityHint={mine ? undefined : t('safety.report.messageHint')}
      className={cn(
        'max-w-[80%] rounded-card px-3 py-2',
        mine ? 'self-end bg-primary' : 'self-start bg-surface-raised',
      )}
      testID={`message-${message.id}`}
    >
      {message.photoPaths ? (
        <View className="py-1">
          <MessagePhotos paths={message.photoPaths} onLongPress={onLongPress} />
        </View>
      ) : null}
      {message.file ? (
        <MessageFile file={message.file} mine={mine} onLongPress={onLongPress} />
      ) : null}
      {message.text ? (
        <Text className={mine ? 'text-on-primary' : undefined}>{message.text}</Text>
      ) : null}
      <Text
        variant="caption"
        tone="secondary"
        className={cn('self-end text-[11px]', mine && 'text-on-primary')}
      >
        {formatTime(message.createdAt.toMillis(), currentLanguage())}
      </Text>
    </Pressable>
  );
}
