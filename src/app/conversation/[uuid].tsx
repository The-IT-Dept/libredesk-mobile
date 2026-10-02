import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Composer } from '@/components/composer';
import { MessageBubble } from '@/components/message';
import { Avatar, ChannelIcon, Empty, Icon, Pill, PriorityBars, Sheet, T, type SheetOption } from '@/components/ui';
import { api, type Page } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fullName } from '@/lib/format';
import { setOpenConversation } from '@/lib/push';
import { useAgents, usePriorities, useStatuses, useTags, useTeams } from '@/lib/queries';
import { realtime } from '@/lib/realtime';
import { radius, useColors } from '@/lib/theme';
import type { Conversation, Message } from '@/lib/types';

type SheetKind = null | 'actions' | 'agent' | 'team' | 'status' | 'snooze' | 'priority' | 'tags';

const SNOOZE = [
  { key: '1h', label: '1 hour' },
  { key: '4h', label: '4 hours' },
  { key: '24h', label: 'Tomorrow (24 hours)' },
  { key: '72h', label: '3 days' },
  { key: '168h', label: 'Next week' },
];

export default function ConversationScreen() {
  const { uuid } = useLocalSearchParams<{ uuid: string }>();
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { user } = useAuth();
  const [sheet, setSheet] = useState<SheetKind>(null);

  const conv = useQuery({ queryKey: ['conversation', uuid], queryFn: () => api<Conversation>(`/api/v1/conversations/${uuid}`) });
  const msgs = useInfiniteQuery({
    queryKey: ['messages', uuid],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api<Page<Message>>(`/api/v1/conversations/${uuid}/messages`, { query: { page: pageParam, page_size: 30 } }),
    getNextPageParam: (last) => (last.page < last.total_pages ? last.page + 1 : undefined),
  });
  const messages = useMemo(() => msgs.data?.pages.flatMap((p) => p.results) ?? [], [msgs.data]);
  const { data: agents } = useAgents();
  const { data: teams } = useTeams();
  const { data: statuses } = useStatuses();
  const { data: priorities } = usePriorities();
  const { data: tags } = useTags();

  // Live updates for this conversation, no banner for its own notifications, and mark it read.
  useEffect(() => {
    setOpenConversation(uuid);
    realtime.subscribe(uuid);
    api(`/api/v1/conversations/${uuid}/last-seen`, { method: 'PUT' })
      .then(() => qc.invalidateQueries({ queryKey: ['lists'] }))
      .catch(() => {});
    return () => {
      setOpenConversation(null);
      realtime.subscribe(null);
    };
  }, [uuid, qc]);

  async function act(fn: () => Promise<unknown>) {
    setSheet(null);
    try {
      await fn();
      Haptics.selectionAsync().catch(() => {});
      qc.invalidateQueries({ queryKey: ['conversation', uuid] });
      qc.invalidateQueries({ queryKey: ['messages', uuid] });
      qc.invalidateQueries({ queryKey: ['lists'] });
    } catch (e) {
      Alert.alert('Update failed', (e as Error).message);
    }
  }

  const put = (path: string, body?: unknown) => api(`/api/v1/conversations/${uuid}${path}`, { method: 'PUT', body });

  const d = conv.data;
  const assignee = agents?.find((a) => a.id === d?.assigned_user_id);
  const team = teams?.find((t) => t.id === d?.assigned_team_id);
  const resolved = d?.status_category === 'resolved';

  const actionOptions: SheetOption[] = d
    ? [
        d.assigned_user_id === user?.id
          ? { key: 'unassign', label: 'Unassign me', icon: 'user-x' }
          : { key: 'assign-me', label: 'Assign to me', icon: 'user-check' },
        { key: 'agent', label: 'Assign to agent…', icon: 'user', hint: assignee ? fullName(assignee) : 'Unassigned' },
        { key: 'team', label: 'Move to team…', icon: 'users', hint: team?.name ?? 'No team' },
        resolved ? { key: 'reopen', label: 'Reopen', icon: 'rotate-ccw' } : { key: 'resolve', label: 'Resolve', icon: 'check-circle' },
        { key: 'snooze', label: 'Snooze…', icon: 'clock' },
        { key: 'status', label: 'Set status…', icon: 'flag', hint: d.status },
        { key: 'priority', label: 'Priority…', icon: 'bar-chart-2', hint: d.priority ?? 'None' },
        { key: 'tags', label: 'Tags…', icon: 'tag', hint: d.tags?.length ? d.tags.join(', ') : 'None' },
        { key: 'unread', label: 'Mark as unread', icon: 'eye-off' },
      ]
    : [];

  function onAction(key: string) {
    switch (key) {
      case 'assign-me':
        return act(() => put('/assignee/user', { assignee_id: user!.id }));
      case 'unassign':
        return act(() => put('/assignee/user/remove'));
      case 'resolve':
        return act(() => put('/status', { status: 'Resolved' }));
      case 'reopen':
        return act(() => put('/status', { status: 'Open' }));
      case 'unread':
        return act(async () => {
          await put('/mark-unread');
          router.back();
        });
      default:
        setSheet(key as SheetKind);
    }
  }

  async function retry(m: Message) {
    await act(() => put(`/messages/${m.uuid}/retry`));
  }

  const header = (
    <View style={{ paddingTop: insets.top, backgroundColor: c.background, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 8, paddingVertical: 8 }}>
        <Pressable onPress={() => router.back()} hitSlop={10} style={{ padding: 6 }}>
          <Icon name="chevron-left" size={26} color={c.primary} />
        </Pressable>
        <Avatar person={d?.contact} size={34} />
        <View style={{ flex: 1 }}>
          <T weight="semibold" size={16} numberOfLines={1}>
            {d ? fullName(d.contact) : ' '}
          </T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            {d ? <ChannelIcon channel={d.inbox_channel} size={11} /> : null}
            <T size={12} muted numberOfLines={1}>
              {d ? `#${d.reference_number} · ${d.inbox_name}` : ''}
            </T>
          </View>
        </View>
        <Pressable onPress={() => setSheet('actions')} hitSlop={10} style={{ padding: 8 }} disabled={!d}>
          <Icon name="more-horizontal" size={22} color={c.foreground} />
        </Pressable>
      </View>
      {d ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 12, paddingBottom: 8, alignItems: 'center' }}>
          <Pressable onPress={() => setSheet('status')}>
            <Pill label={d.snoozed_until && d.status === 'Snoozed' ? `Snoozed` : d.status} tone={resolved ? 'muted' : 'primary'} />
          </Pressable>
          {d.priority ? (
            <Pressable onPress={() => setSheet('priority')} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.sm, backgroundColor: c.muted }}>
              <PriorityBars priority={d.priority} />
              <T size={12} weight="medium" muted>
                {d.priority}
              </T>
            </Pressable>
          ) : null}
          <Pressable onPress={() => setSheet('team')}>
            <Pill label={team ? `${team.emoji ?? ''} ${team.name}`.trim() : 'No team'} tone="muted" />
          </Pressable>
          <Pressable onPress={() => setSheet('agent')}>
            <Pill label={assignee ? fullName(assignee) : 'Unassigned'} tone="muted" />
          </Pressable>
          {(d.tags ?? []).map((t) => (
            <Pill key={t} label={`#${t}`} tone="muted" />
          ))}
        </ScrollView>
      ) : null}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Stack.Screen options={{ headerShown: false }} />
      {header}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {conv.isError ? (
          <Empty icon="alert-circle" title="Couldn't open this conversation" subtitle={(conv.error as Error).message} />
        ) : (
          <FlatList
            inverted
            data={messages}
            keyExtractor={(m) => m.uuid}
            renderItem={({ item }) => <MessageBubble m={item} channel={d?.inbox_channel ?? ''} onRetry={retry} />}
            contentContainerStyle={{ paddingVertical: 12 }}
            onEndReached={() => msgs.hasNextPage && !msgs.isFetchingNextPage && msgs.fetchNextPage()}
            onEndReachedThreshold={0.5}
            keyboardDismissMode="interactive"
            ListFooterComponent={msgs.isFetchingNextPage || msgs.isLoading ? <ActivityIndicator style={{ margin: 16 }} color={c.primary} /> : null}
          />
        )}
        {d ? <Composer conv={d} messages={messages} /> : null}
      </KeyboardAvoidingView>

      <Sheet visible={sheet === 'actions'} title="Conversation" options={actionOptions} onSelect={onAction} onClose={() => setSheet(null)} />
      <Sheet
        visible={sheet === 'agent'}
        title="Assign to"
        onClose={() => setSheet(null)}
        options={[
          { key: '0', label: 'Unassigned', icon: 'user-x', selected: !d?.assigned_user_id },
          ...(agents ?? []).filter((a) => a.enabled).map((a) => ({ key: String(a.id), label: fullName(a), hint: a.email ?? undefined, selected: a.id === d?.assigned_user_id })),
        ]}
        onSelect={(k) => act(() => (k === '0' ? put('/assignee/user/remove') : put('/assignee/user', { assignee_id: Number(k) })))}
      />
      <Sheet
        visible={sheet === 'team'}
        title="Team"
        onClose={() => setSheet(null)}
        options={[
          { key: '0', label: 'No team', icon: 'slash', selected: !d?.assigned_team_id },
          ...(teams ?? []).map((t) => ({ key: String(t.id), label: `${t.emoji ?? ''} ${t.name}`.trim(), selected: t.id === d?.assigned_team_id })),
        ]}
        onSelect={(k) => act(() => (k === '0' ? put('/assignee/team/remove') : put('/assignee/team', { assignee_id: Number(k) })))}
      />
      <Sheet
        visible={sheet === 'status'}
        title="Status"
        onClose={() => setSheet(null)}
        options={(statuses ?? []).map((s) => ({ key: s.name, label: s.name, selected: s.name === d?.status }))}
        onSelect={(k) => (k === 'Snoozed' ? setSheet('snooze') : act(() => put('/status', { status: k })))}
      />
      <Sheet
        visible={sheet === 'snooze'}
        title="Snooze until"
        onClose={() => setSheet(null)}
        options={SNOOZE.map((s) => ({ key: s.key, label: s.label, icon: 'clock' as const }))}
        onSelect={(k) => act(() => put('/status', { status: 'Snoozed', snoozed_until: k }))}
      />
      <Sheet
        visible={sheet === 'priority'}
        title="Priority"
        onClose={() => setSheet(null)}
        options={(priorities ?? []).map((p) => ({ key: p.name, label: p.name, selected: p.name === d?.priority }))}
        onSelect={(k) => act(() => put('/priority', { priority: k }))}
      />
      <Sheet
        visible={sheet === 'tags'}
        title="Tags"
        onClose={() => setSheet(null)}
        options={(tags ?? []).map((t) => ({ key: t.name, label: t.name, selected: d?.tags?.includes(t.name) }))}
        onSelect={(k) => {
          const has = d?.tags?.includes(k);
          // Keep the sheet open so several tags can be toggled.
          api(`/api/v1/conversations/${uuid}/tags`, { method: 'POST', body: { tags: [k], action: has ? 'remove_tags' : 'add_tags' } })
            .then(() => qc.invalidateQueries({ queryKey: ['conversation', uuid] }))
            .catch((e) => Alert.alert('Update failed', e.message));
        }}
      />
    </View>
  );
}
