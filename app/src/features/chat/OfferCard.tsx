import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Button, cn, Input, Sign, Text, useToast } from '@/components';
import { coverHeight, GameCover, type CoverGame } from '@/features/catalog/GameCovers';
import { feel } from '@/features/feel/feel';
import { sendLater } from '@/features/matches/laterOffer';
import { dealAction, OfferError, respondToOffer, type Offer } from '@/features/offers/offersApi';
import { sidesFor, stageOf, type Stage } from '@/features/offers/stage';
import { currentLanguage, formatPrice, isolate } from '@/i18n';
import { colors } from '@/theme/tokens';

import { useClosingOffers } from './closingOffers';
import { FRAME, STAGE_TONE } from './OfferStrip';
import { RateCard } from './RateCard';
import { SwapPair } from './SwapPair';

const ERROR_KEY: Partial<Record<OfferError['reason'], string>> = {
  listingUnavailable: 'offers.errors.listingUnavailable',
  offerExpired: 'chat.errors.offerExpired',
  offerNotPending: 'chat.errors.offerNotPending',
  invalidTransition: 'chat.deal.errors.changed',
  alreadyConfirmed: 'chat.deal.errors.changed',
};

/** How an offer that's over ended. */
function endOf(offer: Offer, gone: boolean, sale: boolean): string {
  if (offer.deal?.status === 'completed' && sale) return 'sold';
  if (offer.deal) return offer.deal.status;
  return gone ? 'gone' : offer.status;
}

/**
 * An offer in the chat (PRD W5, #326), with everything about it: both sides' games, where it stands, and what can be
 * done now. Accepted, it's the deal (W6): "Swapped" counts once both said it, so the card shows who did. Once it's over
 * it shrinks to a line.
 */
export function OfferCard({
  offer,
  me,
  conversationId,
  name,
  gone,
  marked,
  onCounter,
}: {
  offer: Offer;
  me: string;
  conversationId: string;
  name: string;
  /** It ended because one of its games went to someone else. */
  gone: boolean;
  /** Just reached from the strip. */
  marked: boolean;
  onCounter: (offer: Offer) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const closing = useClosingOffers((s) => s.closing[offer.id]);
  const close = useClosingOffers((s) => s.close);
  const stage = closing ? null : stageOf(offer, me);
  const { give, get, giveCash, getCash, sale } = sidesFor(offer, me);

  const failed = (error: unknown, retry?: () => void) => {
    const key = error instanceof OfferError ? ERROR_KEY[error.reason] : undefined;
    toast.show(t(key ?? 'offers.errors.failed'), 'error', !key && retry ? { retry } : undefined);
  };
  const run = async (name: string, action: () => Promise<{ status: string }>) => {
    setBusy(name);
    try {
      const { status } = await action();
      if (status === 'accepted' || status === 'completed') feel('success');
      return true;
    } catch (error) {
      failed(error);
      return false;
    } finally {
      setBusy(null);
    }
  };
  const accept = () =>
    void run('accept', () =>
      respondToOffer({ conversationId, offerId: offer.id, action: 'accept' }),
    );
  const deal = (action: 'confirm' | 'dispute' | 'cancel', reason?: string) =>
    run(action, () =>
      dealAction({ conversationId, offerId: offer.id, action, ...(reason ? { reason } : {}) }),
    );

  /** Over at once, and sent in a moment: it can still be taken back. */
  const end = (action: 'decline' | 'withdraw') => {
    const as = action === 'decline' ? 'declined' : 'withdrawn';
    const send = () => {
      close(offer.id, as);
      respondToOffer({ conversationId, offerId: offer.id, action }).catch((error: unknown) => {
        close(offer.id, null);
        failed(error, send);
      });
    };
    close(offer.id, as);
    const cancel = sendLater(send);
    toast.show(t(`chat.end.${as}`), 'success', {
      undo: () => {
        cancel();
        close(offer.id, null);
      },
    });
  };

  if (!stage) {
    return (
      <View
        className={cn(
          'flex-row items-center justify-center gap-2.5 rounded-card py-1',
          marked && 'bg-surface-raised',
        )}
        testID={`offer-${offer.id}`}
      >
        <View className="opacity-60">
          <SwapPair offer={offer} me={me} width={28} />
        </View>
        <Text variant="caption" tone="secondary" className="shrink">
          {t(`chat.end.${closing ?? endOf(offer, gone, sale)}`)}
        </Text>
      </View>
    );
  }

  const mine = offer.fromUid === me;
  const pages = stage === 'answer' || stage === 'sent';
  return (
    <View
      className={cn(
        'gap-3 rounded-card border-[3px] p-3',
        FRAME[stage],
        marked ? 'bg-surface-raised' : 'bg-surface',
      )}
      testID={`offer-${offer.id}`}
    >
      <View className="flex-row items-center justify-between gap-2">
        <Text className="shrink font-medium" numberOfLines={1}>
          {t(mine ? 'chat.offer.fromMe' : 'chat.offer.fromThem', { name: isolate(name) })}
        </Text>
        <Text className="font-display text-[18px]" tone={STAGE_TONE(stage)}>
          {t(`chat.stage.${stage}`)}
        </Text>
      </View>
      <View className="flex-row items-center justify-center gap-2">
        <Side title={t('chat.offer.youGive')} games={give} cash={giveCash} open={pages} />
        <View className="mt-7">
          {sale ? <View className="w-2" /> : <Sign name="swap" size={40} />}
        </View>
        <Side title={t('chat.offer.youGet')} games={get} cash={getCash} open={pages} />
      </View>
      {offer.note ? (
        <Text variant="caption" tone="secondary" className="text-center">
          {offer.note}
        </Text>
      ) : null}
      {stage === 'answer' ? (
        <View className="gap-2">
          <Button
            fullWidth
            label={t('chat.offer.accept')}
            loading={busy === 'accept'}
            disabled={busy !== null}
            onPress={accept}
            testID={`offer-accept-${offer.id}`}
          />
          <View className="flex-row gap-2">
            <Button
              variant="secondary"
              className="flex-1 px-2"
              label={t('chat.offer.counter')}
              disabled={busy !== null}
              onPress={() => onCounter(offer)}
              testID={`offer-counter-${offer.id}`}
            />
            <Button
              variant="ghost"
              className="flex-1 px-2"
              label={t('chat.offer.decline')}
              disabled={busy !== null}
              onPress={() => end('decline')}
              testID={`offer-decline-${offer.id}`}
            />
          </View>
        </View>
      ) : null}
      {stage === 'sent' ? (
        <Button
          variant="ghost"
          label={t('chat.offer.withdraw')}
          onPress={() => end('withdraw')}
          testID={`offer-withdraw-${offer.id}`}
        />
      ) : null}
      {stage === 'deal' || stage === 'waiting' || stage === 'confirm' ? (
        <Deal
          offer={offer}
          me={me}
          name={name}
          stage={stage}
          sale={sale}
          busy={busy}
          onAct={deal}
        />
      ) : null}
      {stage === 'rate' ? (
        <>
          {offer.deal?.inLibrary && get.length > 0 ? <ToLibrary /> : null}
          <RateCard conversationId={conversationId} offerId={offer.id} name={isolate(name)} />
        </>
      ) : null}
    </View>
  );
}

/** One side's games. They lead to their pages while others can still see them: a deal reserves them. */
function Side({
  title,
  games,
  cash,
  open,
}: {
  title: string;
  games: CoverGame[];
  /** What this side pays, on top of its games or instead of them. */
  cash: number;
  open: boolean;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const width = games.length > 1 ? 62 : 84;
  return (
    <View className="flex-1 items-center gap-1">
      <Text className="font-display text-[19px]" tone="secondary">
        {title}
      </Text>
      {games.length === 0 && cash === 0 ? (
        <Text variant="caption" tone="muted">
          {t('chat.offer.noGames')}
        </Text>
      ) : null}
      {games.length === 0 ? null : (
        <View className="flex-row flex-wrap justify-center gap-1.5">
          {games.map((game) => (
            <Pressable
              key={game.key}
              accessibilityRole={open ? 'button' : 'image'}
              accessibilityLabel={game.gameTitle}
              disabled={!open}
              onPress={() => router.push({ pathname: '/listings/[id]', params: { id: game.key } })}
              className="active:opacity-80"
              testID={`offer-game-${game.key}`}
            >
              <GameCover game={game} width={width} />
            </Pressable>
          ))}
        </View>
      )}
      {cash === 0 ? null : games.length > 0 ? (
        <Text tone="accent" className="font-display text-[24px]" testID="offer-cash">
          {isolate(`+${formatPrice(cash, currentLanguage())}`)}
        </Text>
      ) : (
        <View
          className="items-center justify-center rounded-[12px] border-[3px] border-primary bg-bg"
          style={{ width, height: coverHeight(width) }}
          testID="offer-cash"
        >
          <Text
            tone="accent"
            className="px-1 font-display text-[28px]"
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {isolate(formatPrice(cash, currentLanguage()))}
          </Text>
        </View>
      )}
    </View>
  );
}

/** The swap or the sale itself: it's recorded only when both said it happened, and the card shows who did. */
function Deal({
  offer,
  me,
  name,
  stage,
  sale,
  busy,
  onAct,
}: {
  offer: Offer;
  me: string;
  name: string;
  stage: Stage;
  sale: boolean;
  busy: string | null;
  onAct: (action: 'confirm' | 'dispute' | 'cancel', reason?: string) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const words = sale ? 'sale' : 'swap';
  const confirmedBy = offer.deal?.confirmedBy ?? [];
  const them = offer.fromUid === me ? offer.toUid : offer.fromUid;

  if (stage === 'deal' && cancelling)
    return (
      <View className="gap-2" testID="deal-cancel-panel">
        <Input
          label={t('chat.deal.cancelReason')}
          value={reason}
          onChangeText={setReason}
          maxLength={300}
          testID="deal-cancel-reason"
        />
        <View className="flex-row flex-wrap gap-2">
          <Button
            variant="danger"
            label={t('chat.deal.cancelConfirm')}
            disabled={reason.trim() === '' || busy !== null}
            loading={busy === 'cancel'}
            onPress={() => void onAct('cancel', reason.trim())}
            testID="deal-cancel-confirm"
          />
          <Button
            variant="ghost"
            label={t('chat.deal.keep')}
            onPress={() => setCancelling(false)}
          />
        </View>
      </View>
    );

  return (
    <View className="gap-2.5">
      {stage === 'deal' ? null : (
        <View className="flex-row justify-center gap-5" testID="deal-confirmed">
          <Confirmed name={t('chat.deal.you')} done={confirmedBy.includes(me)} id="me" />
          <Confirmed name={isolate(name)} done={confirmedBy.includes(them)} id="them" />
        </View>
      )}
      {stage === 'waiting' ? (
        <Text tone="secondary" className="text-center" testID="deal-waiting">
          {t('chat.stage.waitingFor', { name: isolate(name) })}
        </Text>
      ) : (
        <>
          {stage === 'confirm' ? (
            <Text className="text-center font-medium">{t(`chat.deal.${words}.did`)}</Text>
          ) : null}
          <View className="flex-row gap-2">
            <Button
              className="flex-1 px-2"
              label={t(`chat.deal.${words}.${stage === 'confirm' ? 'yes' : 'done'}`)}
              loading={busy === 'confirm'}
              disabled={busy !== null}
              onPress={() => void onAct('confirm')}
              testID={stage === 'confirm' ? 'deal-yes' : 'deal-swapped'}
            />
            {stage === 'confirm' ? (
              <Button
                variant="ghost"
                className="flex-1 px-2"
                label={t(`chat.deal.${words}.no`)}
                loading={busy === 'dispute'}
                disabled={busy !== null}
                onPress={() => void onAct('dispute')}
                testID="deal-no"
              />
            ) : (
              <Button
                variant="ghost"
                className="flex-1 px-2"
                label={t('chat.deal.cancel')}
                disabled={busy !== null}
                onPress={() => setCancelling(true)}
                testID="deal-cancel"
              />
            )}
          </View>
        </>
      )}
    </View>
  );
}

/** Whether one side said the swap happened. */
function Confirmed({ name, done, id }: { name: string; done: boolean; id: string }) {
  const { t } = useTranslation();
  return (
    <View
      className="shrink flex-row items-center gap-1.5"
      accessible
      accessibilityLabel={t(done ? 'chat.deal.confirmed' : 'chat.deal.notYet', { name })}
      testID={`confirmed-${id}`}
    >
      <Ionicons
        name={done ? 'checkmark-circle' : 'ellipse-outline'}
        size={24}
        color={done ? colors.success : colors['text-secondary']}
      />
      <Text className="shrink font-medium" tone={done ? 'primary' : 'secondary'} numberOfLines={1}>
        {name}
      </Text>
    </View>
  );
}

function ToLibrary() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <Button
      variant="secondary"
      label={t('chat.deal.toLibrary')}
      onPress={() => router.push({ pathname: '/me/[section]', params: { section: 'library' } })}
      testID="deal-to-library"
    />
  );
}
