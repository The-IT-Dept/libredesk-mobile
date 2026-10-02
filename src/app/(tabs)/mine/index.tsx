import { Stack, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { ConversationList } from '@/components/conversation-list';
import { shouldAskForPush } from '@/lib/push';

export default function Mine() {
  const router = useRouter();

  // First time in after signing in: explain notifications before iOS asks.
  useEffect(() => {
    shouldAskForPush().then((ask) => ask && router.push('/notifications'));
  }, [router]);

  return (
    <>
      <Stack.Screen options={{ title: 'Assigned to me' }} />
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button icon="square.and.pencil" onPress={() => router.push('/compose')} />
      </Stack.Toolbar>
      <ConversationList source={{ kind: 'assigned' }} setBadge />
    </>
  );
}
