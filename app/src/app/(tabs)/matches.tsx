import { Redirect } from 'expo-router';

import { useAuth } from '@/features/auth/AuthProvider';
import { MatchesScreen } from '@/features/matches/MatchesScreen';

/** Matches tab: swaps both sides want, and games to answer about while there are none. */
export default function MatchesTab() {
  const auth = useAuth();
  if (auth.status !== 'signedIn') return <Redirect href="/" />;
  return <MatchesScreen uid={auth.user.uid} />;
}
