import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useEffect, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { cn, Text } from '@/components';
import { useRequireAuth, type SignInReason } from '@/features/auth/authGate';
import { useInboxBadge } from '@/features/inbox/useInboxBadge';
import { currentLanguage, formatNumber } from '@/i18n';
import { colors } from '@/theme/tokens';

import { TAB_BAR_HEIGHT, useTabBarVisibility } from './TabBarVisibility';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** Tab routes in display order (PRD §9-B). In RTL the row mirrors automatically. */
export const TABS = [
  { name: 'index', labelKey: 'tabs.home', icon: 'home-outline', activeIcon: 'home' },
  { name: 'search', labelKey: 'tabs.search', icon: 'search-outline', activeIcon: 'search' },
  { name: 'add', labelKey: 'tabs.add', icon: 'add', activeIcon: 'add' },
  { name: 'inbox', labelKey: 'tabs.inbox', icon: 'chatbubbles-outline', activeIcon: 'chatbubbles' },
  { name: 'profile', labelKey: 'tabs.profile', icon: 'person-outline', activeIcon: 'person' },
] as const satisfies readonly {
  name: string;
  labelKey: string;
  icon: IconName;
  activeIcon: IconName;
}[];

const ANIMATION_MS = 200;

/** Tabs that need an account (PRD W1). Guests get the sign-in sheet first, then land on the tab. */
const SIGN_IN_TABS: Partial<Record<(typeof TABS)[number]['name'], SignInReason>> = {
  add: 'add',
  inbox: 'inbox',
};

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
  const unread = useInboxBadge();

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
              tab.name === 'inbox' && unread > 0 ? t('tabs.inboxUnread', { count: unread }) : label
            }
            accessibilityState={{ selected: focused }}
            onPress={onPress}
            testID={`tab-${tab.name}`}
            className={cn(
              'h-[54px] flex-1 items-center justify-center rounded-button',
              focused && 'bg-primary',
            )}
          >
            <View>
              <Ionicons
                name={focused ? tab.activeIcon : tab.icon}
                size={24}
                color={focused ? colors['on-primary'] : colors['text-secondary']}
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
              ) : null}
            </View>
            <Text
              variant="subheading"
              numberOfLines={1}
              className={cn(
                'text-[17px] leading-[19px]',
                focused ? 'text-on-primary' : 'text-text-secondary',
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
