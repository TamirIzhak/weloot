import { Stack, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';

import { KeyboardView } from '@/components';
import { useAuth } from '@/features/auth/AuthProvider';
import { FeedbackScreen } from '@/features/feedback/FeedbackScreen';

/** Settings → Report a bug or contact us (PRD §9-D). */
export default function Feedback() {
  const { t } = useTranslation();
  const router = useRouter();
  const auth = useAuth();
  return (
    <KeyboardView>
      <ScrollView
        className="flex-1 bg-bg"
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="px-4 py-4 pb-12"
      >
        <Stack.Screen options={{ title: t('feedback.title') }} />
        <FeedbackScreen
          uid={auth.status === 'signedIn' ? auth.user.uid : undefined}
          onDone={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      </ScrollView>
    </KeyboardView>
  );
}
