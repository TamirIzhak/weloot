import { useLocalSearchParams } from 'expo-router';

import { ListingSearchScreen } from '@/features/search/ListingSearchScreen';

/** Search tab: listings near you (PRD W4, #18). `type` changes when Home's search box was tapped: ready to type. */
export default function SearchTab() {
  const { type } = useLocalSearchParams<{ type?: string }>();
  return <ListingSearchScreen {...(type ? { typeRequest: type } : {})} />;
}
