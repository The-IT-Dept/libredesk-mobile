import { Stack, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

import { ConversationList } from '@/components/conversation-list';
import { api } from '@/lib/api';
import { shouldAskForPush } from '@/lib/push';

export default function Mine() {
  const router = useRouter();
  const stats = useQuery({ queryKey: ['notification-stats'], queryFn: () => api<{ unread_count: number }>('/api/v1/notifications/stats'), refetchInterval: 60_000 });
  const unread = (stats.data?.unread_count ?? 0) > 0;

  // First time in after signing in: explain notifications before iOS asks.
  useEffect(() => {
    shouldAskForPush().then((ask) => ask && router.push('/notifications'));
  }, [router]);

  return (
    <>
      <Stack.Screen options={{ title: 'Assigned to me' }} />
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button icon="square.and.pencil" onPress={() => router.push('/compose')} />
        <Stack.Toolbar.Button icon={unread ? 'bell.badge' : 'bell'} onPress={() => router.push('/mine/notifications')} />
      </Stack.Toolbar>
      <ConversationList source={{ kind: 'assigned' }} setBadge />
    </>
  );
}
