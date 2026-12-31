import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { usePathname, useRouter } from 'expo-router';
import { useEffect, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { cn, Dot, Text } from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { useRequireAuth } from '@/features/auth/authGate';
import { useInboxBadge } from '@/features/inbox/useInboxBadge';
import { useNews } from '@/features/news/news';
import { currentLanguage, formatNumber } from '@/i18n';
import { BarChest } from '@/features/wantlist/BarChest';
import { useChestDrop } from '@/features/wantlist/chestDrop';
import { colors } from '@/theme/tokens';

import { TAB_BAR_HEIGHT, useTabBarVisibility } from './TabBarVisibility';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Tab routes in display order (PRD §9-B). In RTL the row mirrors automatically. */
export const TABS = [
  { name: 'index', labelKey: 'tabs.home', icon: 'home-outline' },
  { name: 'search', labelKey: 'tabs.search', icon: 'search-outline' },
  { name: 'stash', labelKey: 'stash.title', icon: 'cube-outline' },
  { name: 'inbox', labelKey: 'tabs.inbox', icon: 'chatbubbles-outline' },
  { name: 'profile', labelKey: 'tabs.profile', icon: 'person-outline' },
] as const satisfies readonly {
  name: string;
  labelKey: string;
  icon: IconName;
}[];

const PATHS = { index: '/', search: '/search', inbox: '/inbox', profile: '/profile' } as const;

type TabName = (typeof TABS)[number]['name'];

/** How far the chest stands out of the bar: hidden, it's gone too. */
const RAISED = 40;

const ANIMATION_MS = 200;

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

/** The bar's five places, with the stash's chest in the middle (owner, 2026-12-31). */
function Tabs({ open, onTab }: { open: TabName | undefined; onTab: (name: TabName) => void }) {
  const { t } = useTranslation();
  const { unread, waiting } = useInboxBadge();
  const homeNews = useNews((s) => s.home);
  const newRating = useRatingNews(open === 'profile');
  /** Tabs with something new behind them. The one that's open shows it inside. */
  const news: Partial<Record<TabName, boolean>> = {
    index: homeNews,
    inbox: waiting && unread === 0,
    profile: newRating,
  };
  return (
    <>
      {TABS.map((tab) => {
        const focused = tab.name === open;
        const label = t(tab.labelKey);
        const dot = !focused && news[tab.name];

        const onPress = () => onTab(tab.name);

        if (tab.name === 'stash') {
          return (
            <Pressable
              key={tab.name}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: focused }}
              onPress={onPress}
              testID="tab-stash"
              className="z-10 -mt-11 flex-1 items-center active:opacity-80"
            >
              <BarChest />
              <Text
                variant="subheading"
                numberOfLines={1}
                className={cn(
                  '-mt-2.5 text-[17px] leading-[19px]',
                  focused ? 'text-accent' : 'text-text-secondary',
                )}
              >
                {label}
              </Text>
            </Pressable>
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
    </>
  );
}

const BAR =
  'absolute bottom-0 end-0 start-0 flex-row items-center border-t-[3px] border-border bg-surface px-2';

/**
 * Bottom tab bar (PRD §3.4): 5 signs with the chest raised in the middle, absolutely positioned so it can slide
 * away while a feed scrolls down (useHideOnScroll) and come straight back on any scroll up.
 */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { hidden, show } = useTabBarVisibility();
  const fullHeight = TAB_BAR_HEIGHT + insets.bottom;

  // Switching tabs always brings the bar back.
  useEffect(() => {
    show();
  }, [state.index, show]);

  // A game can fall into the chest while no other page is over the bar; the bar comes back for it.
  const onTop = (Object.values(PATHS) as string[]).includes(usePathname());
  useEffect(() => {
    useChestDrop.setState({ ready: onTop });
    return () => useChestDrop.setState({ ready: false });
  }, [onTop]);
  const drop = useChestDrop((s) => s.drop);
  useEffect(() => {
    if (drop) show();
  }, [drop, show]);

  const requireAuth = useRequireAuth();
  const router = useRouter();
  const open = state.routes[state.index]?.name as TabName | undefined;

  // Same contract as the default tab bar: listeners may prevent the switch; pressing the active tab is a no-op.
  const pressTab = (name: TabName) => {
    // The stash is a page over the tabs, with the same bar: Back leads to where it was opened from.
    if (name === 'stash') {
      requireAuth('stash', () =>
        router.push({ pathname: '/me/[section]', params: { section: 'wantlist' } }),
      );
      return;
    }
    const route = state.routes.find((r) => r.name === name);
    if (!route) return;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (name === open || event.defaultPrevented) return;
    if (name === 'inbox') requireAuth('inbox', () => navigateToTab(route.key));
    else navigateToTab(route.key);
  };

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: withTiming(hidden.get() * (fullHeight + RAISED), { duration: ANIMATION_MS }) },
    ],
  }));

  return (
    <Animated.View
      style={[animatedStyle, { height: fullHeight, paddingBottom: insets.bottom }]}
      className={BAR}
      accessibilityRole="tablist"
      testID="tab-bar"
    >
      <Tabs open={open} onTab={pressTab} />
    </Animated.View>
  );
}

/** The same bar on the stash, which is a page over the tabs: a tab leads back to it. */
export function StashBar() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{ height: TAB_BAR_HEIGHT + insets.bottom, paddingBottom: insets.bottom }}
      className={BAR}
      accessibilityRole="tablist"
      testID="tab-bar"
    >
      <Tabs
        open="stash"
        onTab={(name) => {
          if (name !== 'stash') router.dismissTo(PATHS[name]);
        }}
      />
    </View>
  );
}
