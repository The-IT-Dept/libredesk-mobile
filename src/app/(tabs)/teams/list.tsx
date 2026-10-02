import { Stack, useLocalSearchParams } from 'expo-router';

import { ConversationList } from '@/components/conversation-list';
import type { ListSource } from '@/lib/queries';

export default function TeamList() {
  const { kind, id, title } = useLocalSearchParams<{ kind: string; id: string; title: string }>();
  const source = (kind === 'team' ? { kind, id: Number(id) } : { kind }) as ListSource;
  return (
    <>
      <Stack.Screen options={{ title: title ?? '', headerLargeTitle: false }} />
      <ConversationList source={source} />
    </>
  );
}
