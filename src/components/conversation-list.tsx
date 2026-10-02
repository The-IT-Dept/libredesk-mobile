import { Stack, useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { relativeTime, fullName } from '@/lib/format';
import { useConversationList, type ListSource, type StatusFilter } from '@/lib/queries';
import { radius, useColors } from '@/lib/theme';
import type { ConversationListItem } from '@/lib/types';
import { Avatar, ChannelIcon, Empty, Icon, PriorityBars, T } from './ui';

export function Row({ item, onPress }: { item: ConversationListItem; onPress: () => void }) {
  const c = useColors();
  const unread = (item.unread_message_count ?? 0) > 0;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: pressed ? c.accent : 'transparent' })}>
      <Avatar person={item.contact} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T weight={unread ? 'semibold' : 'medium'} numberOfLines={1} style={{ flex: 1 }}>
            {fullName(item.contact)}
          </T>
          <PriorityBars priority={item.priority} />
          <ChannelIcon channel={item.inbox_channel} />
          <T size={12} muted style={{ fontVariant: ['tabular-nums'] }}>
            {relativeTime(item.last_message_at)}
          </T>
        </View>
        {item.inbox_channel === 'email' && item.subject ? (
          <T size={12} muted numberOfLines={1}>
            {item.subject}
          </T>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {item.last_message_sender === 'agent' ? <Icon name="corner-up-left" size={13} color={c.success} /> : null}
          <T size={14} weight={unread ? 'medium' : 'regular'} muted={!unread} numberOfLines={1} style={{ flex: 1 }}>
            {item.last_message || ' '}
          </T>
          {unread ? (
            <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}>
              <T size={11} weight="semibold" color={c.primaryForeground}>
                {item.unread_message_count > 9 ? '9+' : item.unread_message_count}
              </T>
            </View>
          ) : null}
        </View>
        <T size={11} muted numberOfLines={1}>
          #{item.reference_number} · {item.inbox_name}
        </T>
      </View>
    </Pressable>
  );
}

const FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'open', label: 'Open' },
  { key: 'snoozed', label: 'Snoozed' },
  { key: 'done', label: 'Done' },
];

export function ConversationList({ source, setBadge }: { source: ListSource; setBadge?: boolean }) {
  const c = useColors();
  const router = useRouter();
  const [filter, setFilter] = useState<StatusFilter>('open');
  const q = useConversationList(source, filter);
  const items = useMemo(() => q.data?.pages.flatMap((p) => p.results) ?? [], [q.data]);

  // The app icon badge counts unread conversations assigned to me.
  useEffect(() => {
    if (setBadge && filter === 'open' && q.data) {
      Notifications.setBadgeCountAsync(items.filter((i) => i.unread_message_count > 0).length).catch(() => {});
    }
  }, [setBadge, filter, q.data, items]);

  // iOS: a native (Liquid Glass) header menu picks the status filter; Android keeps chips.
  const iosMenu =
    source.kind !== 'view' && Platform.OS === 'ios' ? (
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu icon={filter === 'open' ? 'line.3.horizontal.decrease.circle' : 'line.3.horizontal.decrease.circle.fill'} title="Show">
          {FILTERS.map((f) => (
            <Stack.Toolbar.MenuAction key={f.key} isOn={filter === f.key} onPress={() => setFilter(f.key)}>
              {f.label}
            </Stack.Toolbar.MenuAction>
          ))}
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
    ) : null;

  const header =
    source.kind === 'view' ? null : Platform.OS === 'ios' ? (
      filter !== 'open' ? (
        <T size={13} muted style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
          Showing {FILTERS.find((f) => f.key === filter)?.label.toLowerCase()} conversations
        </T>
      ) : null
    ) : (
      <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 16, paddingVertical: 8 }}>
        {FILTERS.map((f) => (
          <Pressable
            key={f.key}
            onPress={() => setFilter(f.key)}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: radius.full,
              backgroundColor: filter === f.key ? c.primary : c.secondary,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: filter === f.key ? c.primary : c.border,
            }}>
            <T size={13} weight="medium" color={filter === f.key ? c.primaryForeground : c.foreground}>
              {f.label}
            </T>
          </Pressable>
        ))}
      </View>
    );

  return (
    <>
    {iosMenu}
    <FlatList
      data={items}
      keyExtractor={(i) => i.uuid}
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: c.background }}
      ListHeaderComponent={header}
      renderItem={({ item }) => <Row item={item} onPress={() => router.push({ pathname: '/conversation/[uuid]', params: { uuid: item.uuid } })} />}
      ItemSeparatorComponent={() => <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border, marginLeft: 68 }} />}
      onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
      onEndReachedThreshold={0.4}
      refreshControl={<RefreshControl refreshing={q.isRefetching && !q.isFetchingNextPage} onRefresh={() => q.refetch()} tintColor={c.primary} />}
      ListEmptyComponent={
        q.isLoading ? (
          <ActivityIndicator style={{ marginTop: 48 }} color={c.primary} />
        ) : q.isError ? (
          <Empty icon="wifi-off" title="Couldn't load conversations" subtitle={(q.error as Error).message} />
        ) : (
          <Empty title="Nothing here" subtitle={filter === 'open' ? "You're all caught up." : undefined} />
        )
      }
      ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator style={{ margin: 16 }} color={c.primary} /> : null}
    />
    </>
  );
}
