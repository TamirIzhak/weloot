import { Redirect, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { KeyboardView, LoadingForm } from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { ListingForm } from '@/features/listings/ListingForm';
import { useListing, type Listing } from '@/features/listings/useListing';

/** The owner corrects a published listing (#278). */
export default function EditListing() {
  const { t } = useTranslation();
  const auth = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const state = useListing(id);
  // As it was when the page opened: "Undo" goes back to it, also after the change came through.
  const [first, setFirst] = useState<Listing | null>(null);
  if (state.status === 'ready' && !first) setFirst(state.listing);

  if (auth.status === 'loading' || (!first && state.status === 'loading')) {
    return (
      <View className="flex-1 bg-bg">
        <LoadingForm />
      </View>
    );
  }
  const open = first?.status === 'active' || first?.status === 'paused';
  if (auth.status !== 'signedIn' || !first || !open || first.userId !== auth.user.uid) {
    return <Redirect href="/profile" />;
  }
  return (
    <KeyboardView>
      <Stack.Screen options={{ title: t('listings.form.editTitle') }} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="px-4 py-4 pb-12">
        <ListingForm uid={auth.user.uid} editing={first} />
      </ScrollView>
    </KeyboardView>
  );
}
