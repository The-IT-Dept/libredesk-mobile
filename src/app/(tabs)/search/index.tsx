import { useQuery } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';

import { Row } from '@/components/conversation-list';
import { Empty } from '@/components/ui';
import { api } from '@/lib/api';
import { useColors } from '@/lib/theme';
import type { ConversationListItem } from '@/lib/types';

// Conversation search (Libredesk needs at least 3 characters), in the native search bar.
export default function Search() {
  const c = useColors();
  const router = useRouter();
  const [q, setQ] = useState('');
  const query = q.trim();
  const results = useQuery({
    queryKey: ['search', query],
    enabled: query.length >= 3,
    queryFn: () => api<{ results: ConversationListItem[] }>('/api/v1/search/conversations', { query: { query, page_size: 40 } }),
  });

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Search',
          headerSearchBarOptions: {
            placeholder: 'Conversations, contacts, #reference',
            autoCapitalize: 'none',
            onChangeText: (e) => setQ(e.nativeEvent.text),
          },
        }}
      />
      <FlatList
        data={query.length >= 3 ? (results.data?.results ?? []) : []}
        keyExtractor={(i) => i.uuid}
        contentInsetAdjustmentBehavior="automatic"
        keyboardDismissMode="on-drag"
        style={{ backgroundColor: c.background }}
        renderItem={({ item }) => <Row item={item} onPress={() => router.push({ pathname: '/conversation/[uuid]', params: { uuid: item.uuid } })} />}
        ItemSeparatorComponent={() => <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border, marginLeft: 68 }} />}
        ListEmptyComponent={
          query.length < 3 ? (
            <Empty icon="search" title="Search conversations" subtitle="Type at least 3 characters: a name, email, subject or reference number." />
          ) : results.isLoading ? (
            <ActivityIndicator style={{ marginTop: 48 }} color={c.primary} />
          ) : (
            <Empty icon="search" title="No matches" />
          )
        }
      />
    </>
  );
}
