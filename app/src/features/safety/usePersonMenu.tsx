import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useToast, type Sheet } from '@/components';

import { setBlocked } from './blockApi';

/** Reporting and blocking someone (PRD W9, #37), the same from their page and from a chat with them. */
export function usePersonMenu(
  uid: string,
  name: string,
  isBlocked: boolean,
  show: (sheet: Sheet) => void,
) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const report = (targetType: 'user' | 'message', targetId: string, quote?: string) =>
    router.push({
      pathname: '/report',
      params: { targetType, targetId, name, ...(quote ? { quote } : {}) },
    });
  const toggleBlock = () =>
    setBlocked(uid, !isBlocked).then(
      () =>
        toast.show(
          t(isBlocked ? 'safety.block.unblocked' : 'safety.block.blocked', { name }),
          'success',
        ),
      () => toast.show(t('offers.errors.failed'), 'error'),
    );
  const confirmBlock = () =>
    show({
      title: t('safety.block.confirmTitle', { name }),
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
    show({
      title: name,
      actions: [
        {
          label: t('safety.report.user'),
          icon: 'flag-outline',
          onPress: () => report('user', uid),
          testID: 'chat-report',
        },
        {
          label: t(isBlocked ? 'safety.block.unblock' : 'safety.block.block'),
          icon: 'ban-outline',
          danger: !isBlocked,
          onPress: isBlocked ? () => void toggleBlock() : confirmBlock,
          testID: 'chat-block',
        },
      ],
    });
  return { report, toggleBlock, openMenu };
}
