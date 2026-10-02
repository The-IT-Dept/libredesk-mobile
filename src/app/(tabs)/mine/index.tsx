import { Stack } from 'expo-router';

import { ConversationList } from '@/components/conversation-list';

export default function Mine() {
  return (
    <>
      <Stack.Screen options={{ title: 'Assigned to me' }} />
      <ConversationList source={{ kind: 'assigned' }} setBadge />
    </>
  );
}
