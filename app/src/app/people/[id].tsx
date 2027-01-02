import { useLocalSearchParams } from 'expo-router';

import { PersonScreen } from '@/features/profile/PersonScreen';

/** Anyone's page, for guests too: their trust signals and the games they have listed. */
export default function Person() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <PersonScreen uid={id} />;
}
