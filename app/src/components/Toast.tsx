import Ionicons from '@expo/vector-icons/Ionicons';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '@/theme/tokens';

import { cn } from './cn';
import { Text } from './Text';

export type ToastTone = 'info' | 'success' | 'error';

type ToastOptions = {
  /** First line, in bold: the game or the thing the message is about. */
  title?: string;
  /** Stands on the message's top edge. */
  picture?: ReactNode;
  /** Takes back what was just done. */
  undo?: () => void;
  /** Failures only: tries the same thing again. Without it, the button only closes the message. */
  retry?: () => void;
};
type ToastMessage = ToastOptions & { id: number; text: string; tone: ToastTone };

/** Long enough to read it and reach "Undo". */
export const TOAST_MS = 7000;

const WIDE = { width: '100%', maxWidth: 448 } as const;

type ToastApi = {
  show: (text: string, tone?: ToastTone, options?: ToastOptions) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

/**
 * The app's one kind of message (owner, 2026-12-31, from a mock-up): a cream card near the bottom of the screen, with
 * "Undo" when there's something to take back. A failure is dark with a gold frame, and stays until it's dealt with.
 * Wrap the app once, in the root layout.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextId = useRef(0);
  const insets = useSafeAreaInsets();

  const show = useCallback<ToastApi['show']>((text, tone = 'info', options) => {
    if (timer.current) clearTimeout(timer.current);
    nextId.current += 1;
    setToast({ ...options, id: nextId.current, text, tone });
    timer.current = tone === 'error' ? null : setTimeout(() => setToast(null), TOAST_MS);
  }, []);
  const act = (action: (() => void) | undefined) => {
    if (timer.current) clearTimeout(timer.current);
    // Closed first: the action may have a message of its own.
    setToast(null);
    action?.();
  };

  const api = useMemo(() => ({ show }), [show]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <View
        pointerEvents="box-none"
        className="absolute end-0 start-0 items-center px-4"
        style={{ bottom: insets.bottom + 96 }}
      >
        {toast ? (
          <Animated.View
            key={toast.id}
            entering={FadeInDown}
            exiting={FadeOutDown}
            pointerEvents="box-none"
            style={WIDE}
            testID="toast"
          >
            {toast.picture ? (
              <View pointerEvents="none" className="z-10 -mb-3 items-center">
                {toast.picture}
              </View>
            ) : null}
            <ToastCard toast={toast} onAct={act} />
          </Animated.View>
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}

function ToastCard({
  toast: { title, text, tone, undo, retry },
  onAct,
}: {
  toast: ToastMessage;
  onAct: (action: (() => void) | undefined) => void;
}) {
  const { t } = useTranslation();
  const failed = tone === 'error';
  const label = failed
    ? t(retry ? 'common.retry' : 'common.gotIt')
    : undo
      ? t('common.undo')
      : null;
  const ink = failed ? 'text-text-primary' : 'text-on-notice';
  return (
    <View
      className={cn(
        'min-h-[60px] flex-row items-center gap-2.5 rounded-2xl py-2 pe-2 ps-4',
        failed ? 'border-2 border-primary bg-bg' : 'bg-notice',
      )}
    >
      {failed ? <Ionicons name="alert-circle-outline" size={26} color={colors.primary} /> : null}
      <View className="flex-1" accessibilityLiveRegion="polite" accessibilityRole="alert">
        {title ? (
          <Text className={cn('font-semibold', ink)} numberOfLines={1}>
            {title}
          </Text>
        ) : null}
        <Text variant="label" className={ink}>
          {text}
        </Text>
      </View>
      {label ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => onAct(failed ? retry : undo)}
          className={cn(
            'min-h-[44px] min-w-[76px] items-center justify-center rounded-xl px-3 active:opacity-80',
            failed ? 'bg-primary' : 'bg-header',
          )}
          testID="toast-action"
        >
          <Text
            variant="subheading"
            className={cn('text-[20px]', failed ? 'text-on-primary' : 'text-text-primary')}
          >
            {label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast must be used inside <ToastProvider>');
  return api;
}

/** Saves something, and when that fails says so, with a button that tries the same thing again. */
export function useSave() {
  const toast = useToast();
  const save = (action: () => Promise<unknown>, failed: string, done?: () => void) => {
    action().then(done, () =>
      toast.show(failed, 'error', { retry: () => save(action, failed, done) }),
    );
  };
  return save;
}
