import { useInfiniteQuery } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { Avatar, Empty, T } from '@/components/ui';
import { api, type Page } from '@/lib/api';
import type { ContactRecord } from '@/lib/contacts';
import { fullName } from '@/lib/format';
import { useColors } from '@/lib/theme';

export default function Contacts() {
  const c = useColors();
  const router = useRouter();
  const list = useInfiniteQuery({
    queryKey: ['contacts'],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api<Page<ContactRecord>>('/api/v1/contacts', { query: { page: pageParam, page_size: 50, order_by: 'users.created_at', order: 'desc' } }),
    getNextPageParam: (last) => (last.page < last.total_pages ? last.page + 1 : undefined),
  });
  // Searching contacts lives in the Search tab, alongside conversations.
  const items = list.data?.pages.flatMap((p) => p.results) ?? [];

  return (
    <>
      <Stack.Screen options={{ title: 'Contacts' }} />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button icon="plus" onPress={() => router.push('/contact-new')} />
      </Stack.Toolbar>
      <FlatList
        data={items}
        keyExtractor={(i) => String(i.id)}
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.background }}
        onEndReached={() => list.hasNextPage && !list.isFetchingNextPage && list.fetchNextPage()}
        onEndReachedThreshold={0.4}
        refreshControl={<RefreshControl refreshing={list.isRefetching} onRefresh={() => list.refetch()} tintColor={c.primary} />}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push({ pathname: '/contacts/[id]', params: { id: String(item.id) } })}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: pressed ? c.accent : 'transparent' })}>
            <Avatar person={item} size={38} />
            <View style={{ flex: 1 }}>
              <T weight="medium" numberOfLines={1}>
                {fullName(item)}
              </T>
              <T size={13} muted numberOfLines={1}>
                {[item.email, item.phone_number].filter(Boolean).join(' · ') || ' '}
              </T>
            </View>
          </Pressable>
        )}
        ItemSeparatorComponent={() => <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border, marginLeft: 66 }} />}
        ListEmptyComponent={
          list.isLoading ? <ActivityIndicator style={{ marginTop: 48 }} color={c.primary} /> : <Empty icon="users" title="No contacts yet" />
        }
        ListFooterComponent={list.isFetchingNextPage ? <ActivityIndicator style={{ margin: 16 }} color={c.primary} /> : null}
      />
    </>
  );
}
