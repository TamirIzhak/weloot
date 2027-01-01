import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { Stack } from 'expo-router/stack';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  isProgramFile,
  MESSAGE_FILE_MAX_BYTES,
  MESSAGE_PHOTOS_MAX,
  MESSAGE_TEXT_MAX,
  messageTargetId,
  type TalkedGame,
} from '@weloot/shared';

import {
  ActionSheet,
  Card,
  cn,
  EmptyState,
  KeyboardView,
  Text,
  useKeyboardSpace,
  useToast,
  type Sheet,
  LoadingChat,
} from '@/components';
import { GameCover } from '@/features/catalog/GameCovers';
import { preparePhoto } from '@/features/listings/photos';
import { pickPhotos, type PhotoSource } from '@/features/listings/pickPhotos';
import {
  markConversationRead,
  OfferError,
  sendMessage,
  useConversation,
  type Conversation,
  type Offer,
} from '@/features/offers/offersApi';
import { openOffers } from '@/features/offers/stage';
import { useUserSettings } from '@/features/profile/settingsApi';
import { Avatar } from '@/features/profile/Avatar';
import { usePublicProfile } from '@/features/profile/usePublicProfile';
import { setBlocked } from '@/features/safety/blockApi';
import { currentLanguage, formatDate, formatTime, isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { clearNotifications } from '../../../modules/tray';
import { useMessages, useOffers, type Message } from './chatApi';
import { FileToSend, MessageFile } from './ChatFile';
import { pickFile, uploadChatFile, type PickedFile } from './pickChatFile';
import { MessagePhotos, PhotosToSend } from './ChatPhotos';
import { uploadChatPhotos } from './uploadChatPhotos';
import { OfferCard } from './OfferCard';
import { OfferStrip } from './OfferStrip';
import { goneOffers, streamOf, type StreamItem } from './stream';
import { SwapPair } from './SwapPair';
import { useClosingOffers } from './closingOffers';

/**
 * Everything with one person (PRD W5, #25, #326): live messages, a card for every offer, the open ones in a strip on
 * top, and the safety tips card. Messages and offers go through Cloud Functions.
 */
export function ConversationScreen({ conversationId, me }: { conversationId: string; me: string }) {
  const { t } = useTranslation();
  const conversation = useConversation(conversationId);
  if (conversation === 'loading') {
    return <LoadingChat />;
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

  const openComposer = (counter?: Offer) =>
    router.push({
      pathname: '/offer/in/[conversationId]',
      params: { conversationId: conversation.id, ...(counter ? { counter: counter.id } : {}) },
    });

  const closing = useClosingOffers((s) => s.closing);
  const open = openOffers(conversation, me).filter((o) => !closing[o.id]);
  const stream = streamOf(
    messages ?? [],
    offers,
    open.map((o) => o.id),
  );
  const gone = goneOffers(messages ?? []);
  const list = useRef<FlatList<StreamItem>>(null);
  const [marked, setMarked] = useState<string | null>(null);
  useEffect(() => {
    if (!marked) return;
    const timer = setTimeout(() => setMarked(null), MARKED_MS);
    return () => clearTimeout(timer);
  }, [marked]);
  const goTo = (offerId: string) => {
    const index = stream.findIndex((item) => item.kind === 'offer' && item.key === offerId);
    if (index < 0) return;
    setMarked(offerId);
    list.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true });
  };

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

  const iWroteYet = messages?.some((m) => m.type === 'text' && m.senderId === me) ?? true;

  return (
    <KeyboardView>
      <Stack.Screen
        options={{
          title: theirName,
          headerStyle: { backgroundColor: colors.header },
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
      <OfferStrip
        offers={open}
        me={me}
        onOpen={goTo}
        onNew={iBlocked ? undefined : () => openComposer()}
      />
      {messages === null ? (
        <View className="flex-1">
          <LoadingChat />
        </View>
      ) : (
        <FlatList
          inverted
          className="flex-1"
          ref={list}
          data={stream}
          extraData={marked}
          keyExtractor={(item) => `${item.kind}-${item.key}`}
          // Not drawn yet: go near it first, then to it.
          onScrollToIndexFailed={({ index, averageItemLength }) => {
            list.current?.scrollToOffset({ offset: averageItemLength * index, animated: false });
            setTimeout(
              () => list.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true }),
              120,
            );
          }}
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
              {startsDay(item, stream[index + 1]) ? (
                <Text variant="caption" tone="muted" className="self-center py-1">
                  {formatDate(item.at, currentLanguage())}
                </Text>
              ) : null}
              {item.kind === 'message' ? (
                <MessageRow message={item.message} me={me} onMenu={openMessageMenu} />
              ) : item.kind === 'offer' ? (
                <OfferCard
                  offer={item.offer}
                  me={me}
                  conversationId={conversation.id}
                  name={theirName}
                  gone={gone.has(item.key)}
                  marked={marked === item.key}
                  onCounter={openComposer}
                />
              ) : (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => goTo(item.offer.id)}
                  className="flex-row items-center justify-center gap-2.5 px-4 py-1 active:opacity-80"
                  testID={`event-${item.event}`}
                >
                  <SwapPair offer={item.offer} me={me} width={28} />
                  <Text variant="caption" tone="secondary" className="shrink">
                    {t(`chat.system.${item.event}`, { defaultValue: t('chat.system.unknown') })}
                  </Text>
                </Pressable>
              )}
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

/** How long a card stays marked after the strip led to it. */
const MARKED_MS = 1100;

/** Whether an item is the first of its day (`older` is the one before it). */
function startsDay(item: StreamItem, older: StreamItem | undefined): boolean {
  const day = (i: StreamItem) => new Date(i.at).toDateString();
  return !older || day(item) !== day(older);
}

/** The safety tips card (PRD W6), shown once, with the first deal. */
const SAFETY_TIPS = ['public', 'check', 'bit', 'prepay', 'report'] as const;

function MessageRow({
  message,
  me,
  onMenu,
}: {
  message: Message;
  me: string;
  onMenu: (message: Message) => void;
}) {
  const { t } = useTranslation();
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
      {message.game ? <AskedGame game={message.game} /> : null}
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

/** The game a question is about, by its cover. A press opens its page. */
function AskedGame({ game }: { game: TalkedGame }) {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('chat.openGame', { title: game.gameTitle })}
      onPress={() => router.push({ pathname: '/listings/[id]', params: { id: game.listingId } })}
      className="self-start py-1 active:opacity-80"
      testID={`asked-${game.listingId}`}
    >
      <GameCover game={{ key: game.listingId, ...game }} width={64} />
    </Pressable>
  );
}
