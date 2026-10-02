import { Stack, useLocalSearchParams } from 'expo-router';

import { ConversationList } from '@/components/conversation-list';

export default function ViewList() {
  const { id, title } = useLocalSearchParams<{ id: string; title: string }>();
  return (
    <>
      <Stack.Screen options={{ title: title ?? '', headerLargeTitle: false }} />
      <ConversationList source={{ kind: 'view', id: Number(id) }} />
    </>
  );
}
