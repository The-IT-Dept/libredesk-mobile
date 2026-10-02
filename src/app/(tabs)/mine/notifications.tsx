import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { Avatar, Empty, T } from '@/components/ui';
import { api } from '@/lib/api';
import { relativeTime } from '@/lib/format';
import { useColors } from '@/lib/theme';

type Notification = {
  id: number;
  created_at: string;
  notification_type: string;
  title: string;
  body: string | null;
  is_read: boolean;
  conversation_uuid: string | null;
  actor_first_name: string | null;
  actor_last_name: string | null;
  actor_avatar_url: string | null;
};

// Everything Libredesk has notified you about (assignments, mentions, replies, SLA), like the web bell.
export default function Notifications() {
  const c = useColors();
  const router = useRouter();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['notifications'], queryFn: () => api<Notification[]>('/api/v1/notifications', { query: { page: 1, page_size: 100 } }) });

  function refresh() {
    qc.invalidateQueries({ queryKey: ['notifications'] });
    qc.invalidateQueries({ queryKey: ['notification-stats'] });
  }

  async function open(n: Notification) {
    if (!n.is_read) api(`/api/v1/notifications/${n.id}/read`, { method: 'PUT' }).then(refresh).catch(() => {});
    if (n.conversation_uuid) router.push({ pathname: '/conversation/[uuid]', params: { uuid: n.conversation_uuid } });
  }

  return (
    <>
      <Stack.Screen options={{ title: 'Notifications', headerLargeTitle: false }} />
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu icon="ellipsis">
          <Stack.Toolbar.MenuAction icon="checkmark.circle" onPress={() => api('/api/v1/notifications/read-all', { method: 'PUT' }).then(refresh)}>
            Mark all as read
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="trash" destructive onPress={() => api('/api/v1/notifications', { method: 'DELETE' }).then(refresh)}>
            Clear all
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
      <FlatList
        data={q.data ?? []}
        keyExtractor={(n) => String(n.id)}
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: c.background }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => q.refetch()} tintColor={c.primary} />}
        renderItem={({ item: n }) => (
          <Pressable onPress={() => open(n)} style={({ pressed }) => ({ flexDirection: 'row', gap: 12, padding: 14, backgroundColor: pressed ? c.accent : n.is_read ? 'transparent' : c.primary + '10' })}>
            <Avatar person={{ first_name: n.actor_first_name ?? 'Libredesk', last_name: n.actor_last_name, avatar_url: n.actor_avatar_url }} size={36} />
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <T weight={n.is_read ? 'regular' : 'semibold'} style={{ flex: 1 }} numberOfLines={2}>
                  {n.title}
                </T>
                <T size={12} muted>
                  {relativeTime(n.created_at)}
                </T>
              </View>
              {n.body ? (
                <T size={13} muted numberOfLines={2}>
                  {n.body}
                </T>
              ) : null}
            </View>
            {!n.is_read ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.primary, marginTop: 6 }} /> : null}
          </Pressable>
        )}
        ItemSeparatorComponent={() => <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border, marginLeft: 62 }} />}
        ListEmptyComponent={q.isLoading ? <ActivityIndicator style={{ marginTop: 48 }} color={c.primary} /> : <Empty icon="bell" title="No notifications" />}
      />
    </>
  );
}
