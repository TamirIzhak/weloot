import { getAuth, signOut, type User } from '@react-native-firebase/auth';
import Constants from 'expo-constants';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, ScrollView, Switch, View } from 'react-native';

import {
  DEFAULT_SEARCH_RADIUS_KM,
  nearestRadiusStop,
  NOTIFICATION_KINDS,
  RADIUS_STOPS_KM,
  wantsNotification,
  type UserSettings,
} from '@weloot/shared';

import { Button, Chip, StepSlider, useSave, useToast } from '@/components';
import { canUseTestSignIn, isTestSignInOn, setTestSignIn } from '@/features/auth/testSignIn';
import { useAuth, type AuthState } from '@/features/auth/AuthProvider';
import { useRequireAuth } from '@/features/auth/authGate';
import { browsingLocationName, useBrowsingLocation } from '@/features/location/browsingLocation';
import { useSavedLocations } from '@/features/location/savedLocations';
import { unregisterPush } from '@/features/notifications/push';
import { legalUrl, supportEmailUrl, supportWhatsAppUrl } from '@/features/profile/links';
import { updateSettings, useUserSettings } from '@/features/profile/settingsApi';
import { feel, useFeel } from '@/features/feel/feel';
import { SettingsRow, SettingsSection } from '@/features/profile/SettingsRow';
import { currentLanguage, LANGUAGES, setLanguage, type Language } from '@/i18n';
import { colors } from '@/theme/tokens';

/**
 * Settings (PRD §9-D). Everyone gets language, browsing location, support, legal and the app version; signed-in
 * users also get their account (sign-in method, phone, saved addresses, sign out), search radius and email offers.
 */
export default function SettingsScreen() {
  const { t } = useTranslation();
  const auth = useAuth();
  const signedIn = auth.status === 'signedIn' && auth.profile.status === 'ready';
  const uid = auth.status === 'signedIn' ? auth.user.uid : undefined;
  const settings = useUserSettings(signedIn ? uid : undefined);
  const ready = settings.status === 'ready' ? settings.settings : null;

  return (
    <ScrollView
      className="flex-1 bg-bg"
      contentContainerClassName="gap-6 px-4 pb-12 pt-4"
      testID="settings"
    >
      <Stack.Screen options={{ title: t('settings.title') }} />
      {signedIn && auth.status === 'signedIn' ? <AccountSection auth={auth} /> : null}
      <PreferencesSection uid={signedIn ? uid : undefined} settings={ready} />
      {signedIn && uid && ready ? <NotificationsSection uid={uid} settings={ready} /> : null}
      {signedIn && uid && ready ? <EmailSection uid={uid} settings={ready} /> : null}
      <SupportSection uid={uid} />
      <LegalSection />
      <AboutSection />
      {auth.status === 'signedIn' ? <SignOutButton /> : null}
    </ScrollView>
  );
}

const PROVIDER_KEYS: Record<string, string> = {
  'google.com': 'auth.methods.google',
  'facebook.com': 'auth.methods.facebook',
  phone: 'auth.methods.phone',
};

/** How the user signs in: their linked providers (Discord accounts are custom-token users `discord:<id>`). */
function signInMethodKeys(user: User): string[] {
  const keys = user.providerData.flatMap((p) =>
    PROVIDER_KEYS[p.providerId] ? [PROVIDER_KEYS[p.providerId] as string] : [],
  );
  if (user.uid.startsWith('discord:')) keys.unshift('auth.methods.discord');
  return keys;
}

function AccountSection({ auth }: { auth: Extract<AuthState, { status: 'signedIn' }> }) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const requireAuth = useRequireAuth();
  const saved = useSavedLocations(auth.user.uid);
  const username = auth.profile.status === 'ready' ? auth.profile.profile.username : '';

  return (
    <SettingsSection title={t('settings.account.title')} testID="settings-account">
      <SettingsRow
        first
        icon="person-outline"
        label={t('settings.account.username')}
        value={username}
      />
      <SettingsRow
        icon="log-in-outline"
        label={t('settings.account.signInWith')}
        value={signInMethodKeys(auth.user)
          .map((key) => t(key))
          .join(' · ')}
      />
      <SettingsRow
        icon="call-outline"
        label={t('settings.account.phone')}
        value={t(
          auth.phoneVerified ? 'settings.account.phoneVerified' : 'settings.account.phoneVerify',
        )}
        onPress={
          auth.phoneVerified
            ? undefined
            : () =>
                requireAuth('phone', () => toast.show(t('settings.account.phoneDone'), 'success'))
        }
        testID="settings-phone"
      />
      <SettingsRow
        icon="home-outline"
        label={t('settings.account.addresses')}
        value={saved.status === 'ready' ? String(saved.items.length) : undefined}
        onPress={() => router.push('/settings/addresses')}
        testID="settings-addresses"
      />
      <SettingsRow
        icon="ban-outline"
        label={t('safety.blocked.title')}
        onPress={() => router.push('/settings/blocked')}
        testID="settings-blocked"
      />
      <SettingsRow
        icon="trash-outline"
        label={t('settings.delete.title')}
        onPress={() => router.push('/settings/delete-account')}
        testID="settings-delete-account"
      />
    </SettingsSection>
  );
}

function PreferencesSection({ uid, settings }: { uid?: string; settings: UserSettings | null }) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const save = useSave();
  const language = currentLanguage();
  const browsing = useBrowsingLocation((s) => s.location);
  const vibrates = useFeel((s) => s.on);
  const setVibrates = useFeel((s) => s.setOn);

  const switchLanguage = async (next: Language) => {
    if (next === language) return;
    try {
      // Saved for notifications in the right language. Not awaited: offline, a Firestore write only resolves once
      // the server has it, but it's already queued locally and syncs after the restart.
      if (uid && settings) {
        updateSettings(uid, { preferredLanguage: next }).catch(() => undefined);
      }
      await setLanguage(next);
    } catch {
      toast.show(t('language.failed'), 'error');
    }
  };

  const changeRadius = (km: number) => {
    if (!uid) return;
    save(() => updateSettings(uid, { searchRadiusKm: km }), t('settings.errors.saveFailed'));
  };

  return (
    <SettingsSection title={t('settings.preferences.title')} testID="settings-preferences">
      <SettingsRow
        first
        icon="language-outline"
        label={t('settings.preferences.language')}
        right={
          <View className="flex-row gap-2">
            {LANGUAGES.map((lang) => (
              <Chip
                key={lang}
                label={t(lang === 'he' ? 'language.hebrew' : 'language.english')}
                selected={lang === language}
                onPress={() => void switchLanguage(lang)}
                testID={`language-${lang}`}
              />
            ))}
          </View>
        }
      />
      <SettingsRow
        icon="location-outline"
        label={t('settings.preferences.browsingLocation')}
        value={browsing ? browsingLocationName(browsing, language) : t('location.chip.choose')}
        onPress={() => router.push('/location')}
        testID="settings-browsing-location"
      />
      {uid && settings ? (
        <View className="border-t border-border px-4 py-3.5" testID="settings-radius">
          <StepSlider
            label={t('settings.preferences.radius')}
            stops={RADIUS_STOPS_KM.map((km) => t('common.km', { value: km }))}
            index={nearestRadiusStop(settings.searchRadiusKm)}
            onChange={(i) => changeRadius(RADIUS_STOPS_KM[i] ?? DEFAULT_SEARCH_RADIUS_KM)}
            testID="radius"
          />
        </View>
      ) : null}
      <SettingsRow
        icon="phone-portrait-outline"
        label={t('settings.preferences.vibration')}
        right={
          <Switch
            value={vibrates}
            onValueChange={(on) => {
              setVibrates(on);
              // So it's felt when switched on.
              feel('thud');
            }}
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor={colors['text-primary']}
            accessibilityLabel={t('settings.preferences.vibration')}
            testID="settings-vibration"
          />
        }
      />
    </SettingsSection>
  );
}

const NOTIFICATION_ICONS = {
  offers: 'swap-horizontal-outline',
  messages: 'chatbubble-outline',
  deals: 'checkmark-done-outline',
  alerts: 'notifications-outline',
} as const;

/** Settings → Notifications (PRD §9-D, #27): which pushes to get; each kind is on unless switched off. */
function NotificationsSection({ uid, settings }: { uid: string; settings: UserSettings }) {
  const { t } = useTranslation();
  const save = useSave();
  return (
    <SettingsSection title={t('settings.notifications.title')} testID="settings-notifications">
      {NOTIFICATION_KINDS.map((kind, i) => (
        <SettingsRow
          key={kind}
          first={i === 0}
          icon={NOTIFICATION_ICONS[kind]}
          label={t(`settings.notifications.${kind}`)}
          right={
            <Switch
              value={wantsNotification(settings.notificationPrefs, kind)}
              onValueChange={(on) =>
                save(
                  () =>
                    updateSettings(uid, {
                      notificationPrefs: { ...settings.notificationPrefs, [kind]: on },
                    }),
                  t('settings.errors.saveFailed'),
                )
              }
              trackColor={{ true: colors.primary, false: colors.border }}
              thumbColor={colors['text-primary']}
              accessibilityLabel={t(`settings.notifications.${kind}`)}
              testID={`notify-${kind}`}
            />
          }
        />
      ))}
    </SettingsSection>
  );
}

function EmailSection({ uid, settings }: { uid: string; settings: UserSettings }) {
  const { t } = useTranslation();
  const save = useSave();
  return (
    <SettingsSection title={t('settings.email.title')}>
      <SettingsRow
        first
        icon="mail-outline"
        label={t('settings.email.offers')}
        value={settings.email}
        right={
          <Switch
            value={settings.marketingOptIn}
            onValueChange={(on) =>
              save(
                () => updateSettings(uid, { marketingOptIn: on }),
                t('settings.errors.saveFailed'),
              )
            }
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor={colors['text-primary']}
            accessibilityLabel={t('settings.email.offers')}
            testID="email-offers"
          />
        }
      />
    </SettingsSection>
  );
}

function SupportSection({ uid }: { uid?: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const id = uid ?? t('settings.support.guest');
  const whatsapp = supportWhatsAppUrl(t('settings.support.whatsappText', { id }));
  const email = supportEmailUrl(
    t('settings.support.emailSubject'),
    t('settings.support.emailBody', { id }),
  );
  return (
    <SettingsSection title={t('settings.support.title')}>
      <SettingsRow
        first
        icon="bug-outline"
        label={t('feedback.title')}
        onPress={() => router.push('/settings/feedback')}
        testID="settings-feedback"
      />
      {whatsapp ? (
        <SettingsRow
          icon="logo-whatsapp"
          label={t('settings.support.whatsapp')}
          onPress={() => void Linking.openURL(whatsapp)}
          testID="support-whatsapp"
        />
      ) : null}
      {email ? (
        <SettingsRow
          icon="mail-outline"
          label={t('settings.support.email')}
          onPress={() => void Linking.openURL(email)}
          testID="support-email"
        />
      ) : null}
    </SettingsSection>
  );
}

/** IGDB asks commercial users for a visible credit (PRD §5.1). */
const IGDB_URL = 'https://www.igdb.com';

function LegalSection() {
  const { t } = useTranslation();
  const language = currentLanguage();
  const terms = legalUrl('terms', language);
  const privacy = legalUrl('privacy', language);
  return (
    <SettingsSection title={t('settings.legal.title')}>
      <SettingsRow
        first
        icon="document-text-outline"
        label={t('settings.legal.terms')}
        value={terms ? undefined : t('settings.comingSoon')}
        disabled={!terms}
        onPress={terms ? () => void Linking.openURL(terms) : undefined}
        testID="legal-terms"
      />
      <SettingsRow
        icon="shield-checkmark-outline"
        label={t('settings.legal.privacy')}
        value={privacy ? undefined : t('settings.comingSoon')}
        disabled={!privacy}
        onPress={privacy ? () => void Linking.openURL(privacy) : undefined}
        testID="legal-privacy"
      />
      <SettingsRow
        icon="game-controller-outline"
        label={t('settings.legal.gameData')}
        onPress={() => void Linking.openURL(IGDB_URL)}
        testID="legal-igdb"
      />
    </SettingsSection>
  );
}

function AboutSection() {
  const { t } = useTranslation();
  return (
    <SettingsSection title={t('settings.about.title')}>
      <SettingsRow
        first
        icon="information-circle-outline"
        label={t('settings.about.version')}
        value={Constants.expoConfig?.version ?? '—'}
        testID="app-version"
      />
      {canUseTestSignIn() ? <TestSignInRow /> : null}
    </SettingsSection>
  );
}

/** Development only: sign in with the test phone numbers without Google's human check (#120). */
function TestSignInRow() {
  const { t } = useTranslation();
  const [on, setOn] = useState(isTestSignInOn);
  return (
    <SettingsRow
      icon="flask-outline"
      label={t('settings.about.testSignIn')}
      right={
        <Switch
          value={on}
          onValueChange={(next) => {
            setTestSignIn(next);
            setOn(next);
          }}
          trackColor={{ true: colors.primary, false: colors.border }}
          thumbColor={colors['text-primary']}
          accessibilityLabel={t('settings.about.testSignIn')}
          testID="test-sign-in"
        />
      }
    />
  );
}

function SignOutButton() {
  const { t } = useTranslation();
  const toast = useToast();
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  return (
    <Button
      variant="secondary"
      fullWidth
      label={t('auth.signOut')}
      loading={leaving}
      onPress={() => {
        setLeaving(true);
        unregisterPush()
          .then(() => signOut(getAuth()))
          .then(() => router.back())
          .catch(() => {
            setLeaving(false);
            toast.show(t('auth.errors.generic'), 'error');
          });
      }}
      testID="sign-out"
    />
  );
}
