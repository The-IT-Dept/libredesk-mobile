import { useLocalSearchParams } from 'expo-router';

import { ConversationView } from '@/components/conversation-view';

export default function ConversationScreen() {
  const { uuid } = useLocalSearchParams<{ uuid: string }>();
  return <ConversationView uuid={uuid} />;
}
