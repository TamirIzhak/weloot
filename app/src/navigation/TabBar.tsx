import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useEffect, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { cn, Dot, Text } from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { useRequireAuth, type SignInReason } from '@/features/auth/authGate';
import { useInboxBadge } from '@/features/inbox/useInboxBadge';
import { useNews } from '@/features/news/news';
import { currentLanguage, formatNumber } from '@/i18n';
import { colors } from '@/theme/tokens';

import { TAB_BAR_HEIGHT, useTabBarVisibility } from './TabBarVisibility';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Tab routes in display order (PRD §9-B). In RTL the row mirrors automatically. */
export const TABS = [
  { name: 'index', labelKey: 'tabs.home', icon: 'home-outline' },
  { name: 'search', labelKey: 'tabs.search', icon: 'search-outline' },
  { name: 'add', labelKey: 'tabs.add', icon: 'add' },
  { name: 'inbox', labelKey: 'tabs.inbox', icon: 'chatbubbles-outline' },
  { name: 'profile', labelKey: 'tabs.profile', icon: 'person-outline' },
] as const satisfies readonly {
  name: string;
  labelKey: string;
  icon: IconName;
}[];

const ANIMATION_MS = 200;

/** Tabs that need an account (PRD W1). Guests get the sign-in sheet first, then land on the tab. */
const SIGN_IN_TABS: Partial<Record<(typeof TABS)[number]['name'], SignInReason>> = {
  add: 'add',
  inbox: 'inbox',
};

/** Whether my rating changed since I last looked at my profile. Leaving the profile counts as having seen it. */
function useRatingNews(onProfile: boolean): boolean {
  const auth = useAuth();
  const uid = auth.status === 'signedIn' ? auth.user.uid : '';
  const count =
    auth.status === 'signedIn' && auth.profile.status === 'ready'
      ? auth.profile.profile.ratingCount
      : null;
  const { ready, noticeRatings } = useNews();
  const seen = useNews((s) => s.noticed[uid]?.ratings);
  useEffect(() => {
    if (!uid || count === null || !ready) return;
    // The first time on this phone, what's there isn't news.
    if (seen === undefined) noticeRatings(uid, count);
    if (onProfile) return () => noticeRatings(uid, count);
  }, [uid, count, ready, seen, onProfile, noticeRatings]);
  return ready && count !== null && seen !== undefined && count > seen;
}

/**
 * Bottom tab bar (PRD §3.4): 5 destinations with an elevated center "+", absolutely positioned so it can slide
 * away while a feed scrolls down (useHideOnScroll) and come straight back on any scroll up.
 */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { hidden, show } = useTabBarVisibility();
  const fullHeight = TAB_BAR_HEIGHT + insets.bottom;

  // Switching tabs always brings the bar back.
  useEffect(() => {
    show();
  }, [state.index, show]);

  const requireAuth = useRequireAuth();
  const { unread, waiting } = useInboxBadge();
  const homeNews = useNews((s) => s.home);
  const newRating = useRatingNews(state.routes[state.index]?.name === 'profile');
  /** Tabs with something new behind them. The one that's open shows it inside. */
  const news: Partial<Record<(typeof TABS)[number]['name'], boolean>> = {
    index: homeNews,
    inbox: waiting && unread === 0,
    profile: newRating,
  };

  // Same contract as the default tab bar: listeners may prevent the switch; pressing the active tab is a no-op.
  const pressTab = (routeKey: string, focused: boolean, reason: SignInReason | undefined) => {
    const event = emitter.emit({ type: 'tabPress', target: routeKey, canPreventDefault: true });
    if (focused || event.defaultPrevented) return;
    if (reason) requireAuth(reason, () => navigateToTab(routeKey));
    else navigateToTab(routeKey);
  };

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: withTiming(hidden.get() * fullHeight, { duration: ANIMATION_MS }) }],
  }));

  return (
    <Animated.View
      style={[animatedStyle, { height: fullHeight, paddingBottom: insets.bottom }]}
      className="absolute bottom-0 start-0 end-0 flex-row items-center border-t-[3px] border-border bg-surface px-2"
      accessibilityRole="tablist"
      testID="tab-bar"
    >
      {TABS.map((tab) => {
        const index = state.routes.findIndex((route) => route.name === tab.name);
        const route = state.routes[index];
        if (!route) return null;
        const focused = state.index === index;
        const label = t(tab.labelKey);
        const dot = !focused && news[tab.name];

        const onPress = () => pressTab(route.key, focused, SIGN_IN_TABS[tab.name]);

        if (tab.name === 'add') {
          return (
            <View key={tab.name} className="flex-1 items-center">
              <Pressable
                accessibilityRole="tab"
                accessibilityLabel={label}
                accessibilityState={{ selected: focused }}
                onPress={onPress}
                testID={`tab-${tab.name}`}
                className="-mt-9 h-[68px] w-[68px] items-center justify-center rounded-[22px] border-[5px] border-surface bg-primary active:bg-primary-pressed"
                style={{ elevation: 6 }}
              >
                <Ionicons name={tab.icon} size={38} color={colors['on-primary']} />
              </Pressable>
            </View>
          );
        }

        return (
          <Pressable
            key={tab.name}
            accessibilityRole="tab"
            accessibilityLabel={
              tab.name === 'inbox' && unread > 0
                ? t('tabs.inboxUnread', { count: unread })
                : dot
                  ? t('tabs.somethingNew', { tab: label })
                  : label
            }
            accessibilityState={{ selected: focused }}
            onPress={onPress}
            testID={`tab-${tab.name}`}
            className={cn(
              'h-[54px] flex-1 items-center justify-center rounded-button border-[3px]',
              // Only a frame: the "+" is the one gold block in the bar.
              focused ? 'border-primary' : 'border-transparent',
            )}
          >
            <View>
              <Ionicons
                name={tab.icon}
                size={24}
                color={focused ? colors.primary : colors['text-secondary']}
              />
              {tab.name === 'inbox' && unread > 0 ? (
                <View
                  className="absolute -end-2 -top-1 min-w-4 items-center rounded-chip bg-danger px-1"
                  testID="inbox-badge"
                >
                  <Text variant="caption" className="text-[10px] font-semibold text-bg">
                    {unread > 99 ? t('tabs.manyUnread') : formatNumber(unread, currentLanguage())}
                  </Text>
                </View>
              ) : dot ? (
                <Dot className="absolute -end-1.5 -top-1" testID={`tab-new-${tab.name}`} />
              ) : null}
            </View>
            <Text
              variant="subheading"
              numberOfLines={1}
              className={cn(
                'text-[17px] leading-[19px]',
                focused ? 'text-accent' : 'text-text-secondary',
              )}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </Animated.View>
  );
}
