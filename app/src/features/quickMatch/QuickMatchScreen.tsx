import { useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useToast } from '@/components';
import { useHomeConsole } from '@/features/home/homeConsole';
import { useBrowsingLocation } from '@/features/location/browsingLocation';
import { useViewer } from '@/features/search/useViewer';
import { colors } from '@/theme/tokens';

import { Intro } from './Intro';
import { saveConsoles, useQuickMatchState } from './quickMatchApi';
import { Round } from './Round';

/**
 * Quick Match (#181): games to say "want it", "have it" or "not for me" about, for swaps with people nearby. The first
 * time, and from the info button (`explaining`), it says what it's for and asks which consoles to show.
 */
export function QuickMatchScreen({
  uid,
  explaining,
  onExplained,
}: {
  uid: string;
  explaining: boolean;
  onExplained: () => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const state = useQuickMatchState(uid);
  const viewer = useViewer();
  const place = useBrowsingLocation((s) => s.location);
  const homeConsole = useHomeConsole((s) => s.platform);
  const [round, setRound] = useState(0);

  if (state === null || viewer.pending) {
    return <ActivityIndicator color={colors.primary} style={{ marginTop: 48 }} />;
  }
  if (explaining || state.platforms.length === 0) {
    const chosen = state.platforms.length > 0 ? state.platforms : homeConsole ? [homeConsole] : [];
    return (
      <Intro
        chosen={chosen}
        onStart={(platforms) => {
          saveConsoles(uid, platforms).catch(() => toast.show(t('quickMatch.saveFailed'), 'error'));
          setRound((n) => n + 1);
          onExplained();
        }}
      />
    );
  }
  return (
    <Round
      // Choosing other consoles or another place starts over.
      key={`${round}-${state.platforms.join()}-${place?.lat},${place?.lng}`}
      uid={uid}
      platforms={state.platforms}
      near={place ? { lat: place.lat, lng: place.lng, radiusKm: viewer.radiusKm } : undefined}
      onAgain={() => setRound((n) => n + 1)}
    />
  );
}
