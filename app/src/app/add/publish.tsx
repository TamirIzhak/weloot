import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';

import { useAuth } from '@/features/auth/AuthProvider';
import { useAddDraft } from '@/features/listings/addDraft';
import { PublishSheet } from '@/features/listings/PublishSheet';

/** "How to list it?", over the page the user is on. */
export default function PublishPage() {
  const router = useRouter();
  const auth = useAuth();
  const [{ game, platform }] = useState(() => useAddDraft.getState());
  if (auth.status !== 'signedIn' || !game || !platform) return <Redirect href="/" />;
  return (
    <PublishSheet
      uid={auth.user.uid}
      game={game}
      platform={platform}
      onClose={() => router.back()}
    />
  );
}
