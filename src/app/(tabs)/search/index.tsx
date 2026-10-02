import { useQuery } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Row } from '@/components/conversation-list';
import { Avatar, Empty, T } from '@/components/ui';
import { api } from '@/lib/api';
import type { ContactRecord } from '@/lib/contacts';
import { fullName } from '@/lib/format';
import { radius, useColors } from '@/lib/theme';
import type { ConversationListItem } from '@/lib/types';

// One search for everything: contacts and conversations (Libredesk needs at least 3 characters).
export default function Search() {
  const c = useColors();
  const router = useRouter();
  const [q, setQ] = useState('');
  const query = q.trim();
  const ready = query.length >= 3;
  const contacts = useQuery({
    queryKey: ['contact-search', query],
    enabled: ready,
    queryFn: () => api<ContactRecord[]>('/api/v1/contacts/search', { query: { query, limit: 6 } }).catch(() => []),
  });
  const convs = useQuery({
    queryKey: ['search', query],
    enabled: ready,
    queryFn: () => api<{ results: ConversationListItem[] }>('/api/v1/search/conversations', { query: { query, page_size: 40 } }),
  });
  const loading = ready && (contacts.isLoading || convs.isLoading);
  const none = ready && !loading && !contacts.data?.length && !convs.data?.results.length;
  const card = { backgroundColor: c.card, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, overflow: 'hidden' } as const;
  const heading = (t: string) => (
    <T size={12} weight="medium" muted style={{ textTransform: 'uppercase', marginHorizontal: 20, marginTop: 12, marginBottom: 6 }}>
      {t}
    </T>
  );

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Search',
          headerSearchBarOptions: {
            placeholder: 'Contacts, conversations, #reference',
            autoCapitalize: 'none',
            onChangeText: (e) => setQ(e.nativeEvent.text),
          },
        }}
      />
      <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardDismissMode="on-drag" style={{ backgroundColor: c.background }} contentContainerStyle={{ paddingBottom: 24 }}>
        {!ready ? (
          <Empty icon="search" title="Search everything" subtitle="Type at least 3 characters: a name, email, phone, subject or reference number." />
        ) : loading ? (
          <ActivityIndicator style={{ marginTop: 48 }} color={c.primary} />
        ) : none ? (
          <Empty icon="search" title="No matches" />
        ) : (
          <>
            {contacts.data?.length ? (
              <>
                {heading('Contacts')}
                <View style={[card, { marginHorizontal: 16 }]}>
                  {contacts.data.map((ct, i) => (
                    <Pressable
                      key={ct.id}
                      onPress={() => router.push({ pathname: '/contacts/[id]', params: { id: String(ct.id) } })}
                      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, backgroundColor: pressed ? c.accent : 'transparent', borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: c.border })}>
                      <Avatar person={ct} size={34} />
                      <View style={{ flex: 1 }}>
                        <T weight="medium" numberOfLines={1}>
                          {fullName(ct)}
                        </T>
                        <T size={13} muted numberOfLines={1}>
                          {[ct.email, ct.phone_number].filter(Boolean).join(' · ')}
                        </T>
                      </View>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
            {convs.data?.results.length ? (
              <>
                {heading('Conversations')}
                {convs.data.results.map((item, i) => (
                  <View key={item.uuid}>
                    {i ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border, marginLeft: 68 }} /> : null}
                    <Row item={item} onPress={() => router.push({ pathname: '/conversation/[uuid]', params: { uuid: item.uuid } })} />
                  </View>
                ))}
              </>
            ) : null}
          </>
        )}
      </ScrollView>
    </>
  );
}
