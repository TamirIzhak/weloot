import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';

import { Text, useToast } from '@/components';
import { currentLanguage, setLanguage } from '@/i18n';
import { colors } from '@/theme/tokens';

import { useAuthGate } from './authGate';
import { rememberSignIn } from './resumeSignIn';

/** Switches to the other language, named in that language so its readers recognise it. */
export function LanguageButton() {
  const { t } = useTranslation();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const other = currentLanguage() === 'he' ? 'en' : 'he';

  const change = async () => {
    setBusy(true);
    try {
      // Without the note the sheet stays closed after the restart, which is no reason not to switch.
      await rememberSignIn(useAuthGate.getState().reason).catch(() => undefined);
      await setLanguage(other);
    } catch {
      toast.show(t('language.failed'), 'error');
      setBusy(false);
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={() => void change()}
      className="h-11 flex-row items-center gap-2 rounded-button border-2 border-border bg-surface px-3.5 active:opacity-80"
      testID={`sign-in-language-${other}`}
    >
      <Ionicons name="language-outline" size={20} color={colors.primary} />
      <Text className="font-medium">
        {t(other === 'he' ? 'language.hebrew' : 'language.english')}
      </Text>
    </Pressable>
  );
}
