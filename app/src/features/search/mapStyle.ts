import { colors } from '@/theme/tokens';

/** Google's map is free in the app only with a key in the build; without one the list is all there is. */
export const MAP_AVAILABLE = Boolean(process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_KEY);

/** The app's dark brown, on the map itself. Set here, not with a map ID, which would make the map a paid one. */
export const MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: colors.surface }] },
  { elementType: 'labels.text.fill', stylers: [{ color: colors['text-secondary'] }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: colors.bg }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: colors.border }] },
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: colors.bg }] },
];
