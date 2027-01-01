import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { PLATFORMS } from '@weloot/shared';

import {
  Button,
  Card,
  Chip,
  ConsoleName,
  EmptyState,
  ErrorState,
  Text,
  useSave,
  IconButton,
  LoadingRows,
} from '@/components';
import { GameCover } from '@/features/catalog/GameCovers';
import { currentLanguage, formatNumber } from '@/i18n';

import { deleteAlert, useAlerts } from './alertsApi';

/**
 * Profile → Alerts (PRD W8, #49): the "Notify me" alerts, each with its console and distance, removable. Want list
 * games alert too, which the screen says, so nobody is surprised by a push.
 */
export function AlertsScreen({ uid }: { uid: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const save = useSave();
  const language = currentLanguage();
  const state = useAlerts(uid);

  if (state.status === 'loading') return <LoadingRows picture="none" />;
  if (state.status === 'error') return <ErrorState title={t('alerts.loadFailed')} />;
  return (
    <View className="gap-4" testID="alerts">
      <Card className="gap-2 p-4">
        <Text tone="secondary">{t('alerts.wantlistNote')}</Text>
        <Text variant="caption" tone="muted">
          {t('alerts.limitsNote')}
        </Text>
        <Button
          variant="ghost"
          label={t('alerts.openWantlist')}
          onPress={() => router.push('/me/wantlist')}
        />
      </Card>
      {state.items.length === 0 ? (
        <EmptyState
          title={t('alerts.emptyTitle')}
          body={t('alerts.emptyBody')}
          primaryAction={{ label: t('wantlist.findGames'), onPress: () => router.push('/search') }}
          testID="alerts-empty"
        />
      ) : (
        state.items.map((alert) => (
          <Card
            key={alert.id}
            className="flex-row items-center gap-3 p-3"
            testID={`alert-${alert.id}`}
          >
            <GameCover
              game={{
                key: alert.id,
                igdbGameId: alert.igdbGameId,
                gameTitle: alert.gameTitle,
              }}
              width={48}
            />
            <View className="flex-1 gap-1.5">
              <Text className="font-medium" numberOfLines={2}>
                {alert.gameTitle}
              </Text>
              <View className="flex-row flex-wrap items-center gap-1.5">
                {alert.platform ? (
                  <ConsoleName label={PLATFORMS[alert.platform].label} />
                ) : (
                  <Chip label={t('wantlist.anyConsole')} />
                )}
                <Text variant="caption" tone="muted">
                  {alert.lat === undefined
                    ? t('alerts.anywhere')
                    : t('alerts.within', { km: formatNumber(alert.radiusKm, language) })}
                </Text>
              </View>
            </View>
            <IconButton
              sign="remove"
              label={t('alerts.remove')}
              onPress={() => save(() => deleteAlert(uid, alert.id), t('alerts.errors.saveFailed'))}
              testID={`alert-remove-${alert.id}`}
            />
          </Card>
        ))
      )}
    </View>
  );
}
