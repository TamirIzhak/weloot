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
import { Pressable, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeInDown,
  FadeOutDown,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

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
  /** Goes on to what was just made, when there's nothing to take back. */
  go?: Answer;
  /** Failures only: tries the same thing again. Without it, the button only closes the message. */
  retry?: () => void;
  /** Gone sooner than others: what it's about is over by then. */
  ms?: number;
  /** About something the user didn't touch: stays until it's answered, and nothing happens without an answer. */
  ask?: { question: string; yes: Answer; no: Answer; mistake: Answer };
};
type Answer = { label: string; onPress?: () => void };
type ToastMessage = ToastOptions & { id: number; text: string; tone: ToastTone };

/** Long enough to read it and reach "Undo". */
export const TOAST_MS = 7000;

/** Pushed this far, or flicked this fast (points a second), sends the message away. */
const FAR = 70;
const FLICK = 500;
const OUT_MS = 160;

/** Whether a finished swipe sends the message away. */
export function thrown(moved: number, speed: number): boolean {
  'worklet';
  return Math.abs(moved) > FAR || (Math.abs(speed) > FLICK && speed * moved > 0);
}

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
    timer.current =
      tone === 'error' || options?.ask
        ? null
        : setTimeout(() => setToast(null), options?.ms ?? TOAST_MS);
  }, []);
  const act = (action: (() => void) | undefined) => {
    if (timer.current) clearTimeout(timer.current);
    // Closed first: the action may have a message of its own.
    setToast(null);
    action?.();
  };

  /** Swiped away, unless another message took its place meanwhile. */
  const drop = (id: number) => setToast((now) => (now?.id === id ? null : now));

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
            {toast.ask ? (
              <>
                <Picture>{toast.picture}</Picture>
                <AskCard toast={toast} ask={toast.ask} onAct={act} />
              </>
            ) : (
              <SwipeAway onAway={() => drop(toast.id)}>
                <Picture>{toast.picture}</Picture>
                <ToastCard toast={toast} onAct={act} />
              </SwipeAway>
            )}
          </Animated.View>
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}

function Picture({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <View pointerEvents="none" className="z-10 -mb-3 items-center">
      {children}
    </View>
  );
}

/** Pushed aside, to either side, a message goes before its time. A question isn't: it waits for an answer. */
function SwipeAway({ onAway, children }: { onAway: () => void; children: ReactNode }) {
  const { width } = useWindowDimensions();
  const x = useSharedValue(0);
  const pan = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .maxPointers(1)
    .onUpdate((event) => {
      x.set(event.translationX);
    })
    .onEnd((event) => {
      if (!thrown(event.translationX, event.velocityX)) {
        x.set(withTiming(0, { duration: OUT_MS }));
        return;
      }
      const side = event.translationX < 0 ? -1 : 1;
      x.set(
        withTiming(side * width, { duration: OUT_MS }, () => {
          scheduleOnRN(onAway);
        }),
      );
    })
    .onFinalize((_event, done) => {
      if (!done) x.set(withTiming(0, { duration: OUT_MS }));
    });
  const place = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }],
    opacity: 1 - Math.min(1, Math.abs(x.get()) / width),
  }));
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={place}>{children}</Animated.View>
    </GestureDetector>
  );
}

function ToastCard({
  toast: { title, text, tone, undo, go, retry },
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
      : (go?.label ?? null);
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
          onPress={() => onAct(failed ? retry : (undo ?? go?.onPress))}
          className={cn(
            'min-h-[44px] min-w-[76px] items-center justify-center rounded-xl px-3 active:opacity-80',
            failed ? 'bg-primary' : 'bg-header',
          )}
          testID="toast-action"
        >
          <Text
            variant="subheading"
            className={cn('text-[17px]', failed ? 'text-on-primary' : 'text-text-primary')}
          >
            {label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function AskCard({
  toast: { title, text },
  ask: { question, yes, no, mistake },
  onAct,
}: {
  toast: ToastMessage;
  ask: NonNullable<ToastOptions['ask']>;
  onAct: (action: (() => void) | undefined) => void;
}) {
  return (
    <View className="gap-3 rounded-2xl bg-notice p-4" testID="toast-ask">
      <View accessibilityLiveRegion="polite" accessibilityRole="alert">
        {title ? <Text className="font-semibold text-on-notice">{title}</Text> : null}
        <Text variant="label" className="text-on-notice">
          {text}
        </Text>
      </View>
      <Text variant="subheading" className="text-[20px] text-on-notice">
        {question}
      </Text>
      <View className="flex-row gap-2">
        {[yes, no].map((answer) => (
          <Pressable
            key={answer.label}
            accessibilityRole="button"
            onPress={() => onAct(answer.onPress)}
            className={cn(
              'min-h-[46px] flex-1 items-center justify-center rounded-xl border-2 border-header active:opacity-80',
              answer === yes && 'bg-header',
            )}
            testID={answer === yes ? 'toast-yes' : 'toast-no'}
          >
            <Text
              variant="subheading"
              className={cn('text-[17px]', answer === yes ? 'text-text-primary' : 'text-header')}
            >
              {answer.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => onAct(mistake.onPress)}
        className="-mb-2 -mt-1 min-h-[44px] items-center justify-center active:opacity-80"
        testID="toast-mistake"
      >
        <Text variant="label" className="text-on-notice underline">
          {mistake.label}
        </Text>
      </Pressable>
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
