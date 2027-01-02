import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import {
  FEEDBACK_CONTACT_MAX,
  FEEDBACK_KINDS,
  FEEDBACK_PHOTOS_MAX,
  FEEDBACK_TEXT_MAX,
  FEEDBACK_TEXT_MIN,
  type FeedbackKind,
} from '@weloot/shared';

import { Button, Chip, Input, Text, useToast } from '@/components';
import { PhotosToSend } from '@/features/chat/ChatPhotos';
import { preparePhoto } from '@/features/listings/photos';
import { pickPhotos } from '@/features/listings/pickPhotos';

import { isFeedbackLimit, sendFeedback } from './feedbackApi';

/** Report a bug, share an idea or ask something (PRD §9-D). Open to guests, who can't add screenshots. */
export function FeedbackScreen({ uid, onDone }: { uid: string | undefined; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const [kind, setKind] = useState<FeedbackKind>('bug');
  const [text, setText] = useState('');
  const [contact, setContact] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [sending, setSending] = useState(false);

  const addPhotos = async () => {
    try {
      const assets = await pickPhotos('library', FEEDBACK_PHOTOS_MAX - photos.length);
      if (!assets) {
        toast.show(t('listings.photos.permissionDenied'), 'error');
        return;
      }
      const prepared = await Promise.all(
        assets.map((asset) => preparePhoto(asset.uri, asset.width, asset.height)),
      );
      setPhotos((current) => [...current, ...prepared].slice(0, FEEDBACK_PHOTOS_MAX));
    } catch {
      toast.show(t('listings.photos.prepareFailed'), 'error');
    }
  };

  const send = async () => {
    setSending(true);
    try {
      await sendFeedback({ kind, text: text.trim(), contact: contact.trim(), uid, photos });
      toast.show(t('feedback.sent'), 'success');
      onDone();
    } catch (error) {
      toast.show(t(isFeedbackLimit(error) ? 'feedback.tooMany' : 'feedback.failed'), 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <View className="gap-5" testID="feedback-screen">
      <View className="flex-row flex-wrap gap-2" accessibilityRole="radiogroup">
        {FEEDBACK_KINDS.map((k) => (
          <Chip
            key={k}
            label={t(`feedback.kinds.${k}`)}
            selected={kind === k}
            onPress={() => setKind(k)}
            testID={`feedback-kind-${k}`}
          />
        ))}
      </View>
      <Input
        label={t(`feedback.ask.${kind}`)}
        value={text}
        onChangeText={setText}
        multiline
        maxLength={FEEDBACK_TEXT_MAX}
        testID="feedback-text"
      />
      {uid ? (
        <View className="gap-3">
          {photos.length > 0 ? (
            <PhotosToSend
              uris={photos}
              sending={sending}
              onRemove={(uri) => setPhotos(photos.filter((photo) => photo !== uri))}
            />
          ) : null}
          <Button
            variant="secondary"
            className="self-start"
            label={t('feedback.addPhoto')}
            disabled={sending || photos.length >= FEEDBACK_PHOTOS_MAX}
            onPress={() => void addPhotos()}
            testID="feedback-photos"
          />
        </View>
      ) : null}
      <Input
        label={t('feedback.contact')}
        value={contact}
        onChangeText={setContact}
        autoCapitalize="none"
        maxLength={FEEDBACK_CONTACT_MAX}
        testID="feedback-contact"
      />
      <Text variant="caption" tone="secondary">
        {t('feedback.included')}
      </Text>
      <Button
        size="lg"
        label={t('feedback.send')}
        disabled={text.trim().length < FEEDBACK_TEXT_MIN}
        loading={sending}
        onPress={() => void send()}
        testID="feedback-send"
      />
    </View>
  );
}
