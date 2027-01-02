import { usePathname, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler } from 'react-native';

import { useToast } from '@/components';

/** How long the message stays, and Back leaves. */
export const LEAVE_MS = 3000;

/**
 * Android's Back never closes the app by surprise (owner, 2027-01-02): with nowhere to go back to, as on a page opened
 * from a link, it goes Home; on Home it says that another one leaves.
 */
export function LeaveGuard() {
  const { t } = useTranslation();
  const router = useRouter();
  const path = usePathname();
  const toast = useToast();
  const saidAt = useRef(-Infinity);
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      // Pages and tabs go back by themselves.
      if (router.canGoBack()) return false;
      if (path !== '/') {
        router.replace('/');
        return true;
      }
      if (Date.now() - saidAt.current < LEAVE_MS) {
        saidAt.current = -Infinity;
        return false;
      }
      saidAt.current = Date.now();
      toast.show(t('common.backAgain'), 'info', { ms: LEAVE_MS });
      return true;
    });
    return () => back.remove();
  }, [path, router, t, toast]);
  return null;
}
