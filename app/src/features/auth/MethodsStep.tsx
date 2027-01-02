import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, Pressable, View } from 'react-native';

import { Button, cn, Text } from '@/components';
import { brandColors, colors } from '@/theme/tokens';

import { authErrorKey } from './errors';
import { GOOGLE_LOGO } from './googleLogo';
import {
  isMethodConfigured,
  SignInCancelled,
  signInWithMethod,
  SOCIAL_METHODS,
  type SocialMethod,
} from './socialSignIn';

const LOGO_SIZE = 34;

/** Each service's own logo in its own colours, on white, as their rules for sign-in buttons ask. */
function Logo({ method }: { method: SocialMethod }) {
  if (method === 'google')
    return (
      <Image
        source={{ uri: GOOGLE_LOGO }}
        fadeDuration={0}
        style={{ width: LOGO_SIZE, height: LOGO_SIZE }}
        accessible={false}
      />
    );
  return method === 'facebook' ? (
    <Ionicons name="logo-facebook" size={LOGO_SIZE + 4} color={brandColors.facebook} />
  ) : (
    <Ionicons name="logo-discord" size={LOGO_SIZE + 4} color={brandColors.discord} />
  );
}

const NAMES: Record<SocialMethod, string> = {
  google: 'Google',
  facebook: 'Facebook',
  discord: 'Discord',
};

/**
 * Sign-in step 1 (PRD W1): Google, Facebook, Discord or phone. A social sign-in changes the auth state, which
 * moves the sheet on; `onPhone` goes to the phone step. Methods without their public ID in app/.env are hidden,
 * except in development, where they show as "not set up yet" (docs/OWNER-TODO.md).
 */
export function MethodsStep({ title, onPhone }: { title: string; onPhone: () => void }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<SocialMethod | null>(null);
  const [error, setError] = useState<string | undefined>();

  const signIn = async (method: SocialMethod) => {
    setBusy(method);
    setError(undefined);
    try {
      await signInWithMethod(method);
    } catch (e) {
      if (!(e instanceof SignInCancelled)) setError(t(authErrorKey(e)));
    } finally {
      setBusy(null);
    }
  };

  const shown = SOCIAL_METHODS.filter((method) => __DEV__ || isMethodConfigured(method));

  return (
    <View className="gap-6" testID="methods-step">
      <View className="gap-2">
        <Text variant="title">{title}</Text>
        <Text tone="secondary">{t('auth.methods.subtitle')}</Text>
      </View>
      {shown.length > 0 ? (
        <>
          <View className="flex-row justify-center gap-4">
            {shown.map((method) => {
              const configured = isMethodConfigured(method);
              const off = !configured || busy !== null;
              return (
                <Pressable
                  key={method}
                  accessibilityRole="button"
                  accessibilityLabel={t(`auth.methods.${method}`)}
                  accessibilityState={{ disabled: off, busy: busy === method }}
                  disabled={off}
                  onPress={() => void signIn(method)}
                  className={cn(
                    'w-24 items-center gap-2 active:opacity-80',
                    (!configured || (busy !== null && busy !== method)) && 'opacity-50',
                  )}
                  testID={`sign-in-${method}`}
                >
                  <View
                    className="h-[68px] w-[68px] items-center justify-center rounded-card"
                    style={{ backgroundColor: brandColors.plate }}
                  >
                    {busy === method ? (
                      <ActivityIndicator color={colors.bg} />
                    ) : (
                      <Logo method={method} />
                    )}
                  </View>
                  <Text className="text-center font-medium">{NAMES[method]}</Text>
                  {configured ? null : (
                    <Text variant="caption" tone="muted" className="text-center">
                      {t('auth.methods.notSetUp')}
                    </Text>
                  )}
                </Pressable>
              );
            })}
          </View>
          <View className="flex-row items-center gap-3">
            <View className="h-[2px] flex-1 bg-border" />
            <Text variant="caption" tone="secondary">
              {t('auth.methods.or')}
            </Text>
            <View className="h-[2px] flex-1 bg-border" />
          </View>
        </>
      ) : null}
      <Button
        variant="secondary"
        className="self-center"
        label={t('auth.methods.phone')}
        icon={<Ionicons name="call-outline" size={22} color={colors['text-primary']} />}
        disabled={busy !== null}
        onPress={onPhone}
        testID="sign-in-phone"
      />
      {error ? (
        <Text tone="danger" accessibilityLiveRegion="polite" testID="methods-error">
          {error}
        </Text>
      ) : null}
      <Text variant="caption" tone="muted">
        {t('auth.methods.phoneNote')}
      </Text>
    </View>
  );
}
