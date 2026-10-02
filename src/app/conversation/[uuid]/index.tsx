import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/build/react-navigation/elements';
import { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Platform, Pressable, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewProps } from 'react-native';
import { KeyboardChatScrollView, KeyboardGestureArea } from 'react-native-keyboard-controller';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COMPOSER_INPUT_ID, Composer, type Draft } from '@/components/composer';
import { MessageBubble } from '@/components/message';
import { Avatar, ChannelIcon, Empty, Pill, PriorityBars, SlaChip, T } from '@/components/ui';
import { api, type Page } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fullName, slaBadges } from '@/lib/format';
import { setOpenConversation } from '@/lib/push';
import { useAgents, usePriorities, useStatuses, useTags, useTeams } from '@/lib/queries';
import { realtime } from '@/lib/realtime';
import { fonts, radius, useColors } from '@/lib/theme';
import type { Conversation, Message } from '@/lib/types';

const SNOOZE = [
  { key: '1h', label: '1 hour' },
  { key: '4h', label: '4 hours' },
  { key: '24h', label: 'Tomorrow' },
  { key: '72h', label: '3 days' },
  { key: '168h', label: 'Next week' },
];

// The thread's scroll view: keyboard-controller's chat scroll view, which lifts the messages with
// the keyboard and allows interactive dismissal (their KeyboardChatScrollView example, in its
// non-inverted mode). The list is deliberately not inverted: a flipped scroll view makes iOS 26
// draw its scroll edge (glass) blur over the whole thread.
const ChatScroll = forwardRef<any, ScrollViewProps & { extra: SharedValue<number>; chatRef: { current: any } }>(({ extra, chatRef, ...props }, ref) => {
  const insets = useSafeAreaInsets();
  // Hand the instance to both FlatList and the screen: scrolling to the end must go through
  // KeyboardChatScrollView itself (it tracks the offset), as in keyboard-controller's example.
  const setRef = useCallback(
    (instance: any) => {
      chatRef.current = instance;
      if (typeof ref === 'function') ref(instance);
      else if (ref) ref.current = instance;
    },
    [ref, chatRef],
  );
  return (
    <KeyboardChatScrollView
      ref={setRef}
      {...props}
      offset={insets.bottom - 6}
      extraContentPadding={extra}
      keyboardDismissMode="interactive"
      automaticallyAdjustContentInsets={false}
      contentInsetAdjustmentBehavior="never"
    />
  );
});
ChatScroll.displayName = 'ChatScroll';

// Top of the thread: who this is and where the conversation stands.
function ThreadHeader({ d, assignee, team, onContact }: { d: Conversation; assignee?: string; team?: string; onContact: () => void }) {
  const c = useColors();
  return (
    <Pressable onPress={onContact} style={{ alignItems: 'center', paddingHorizontal: 24, paddingTop: 8, paddingBottom: 20, gap: 8 }}>
      <Avatar person={d.contact} size={64} />
      <View style={{ alignItems: 'center', gap: 2 }}>
        <T weight="semibold" size={18}>
          {fullName(d.contact)}
        </T>
        <T size={13} muted>
          {[d.contact.email, d.contact.phone_number].filter(Boolean).join(' · ')}
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 }}>
          <ChannelIcon channel={d.inbox_channel} size={11} />
          <T size={12} muted>
            {d.inbox_name} · #{d.reference_number}
          </T>
        </View>
        {d.inbox_channel === 'email' && d.subject ? (
          <T size={14} weight="medium" style={{ textAlign: 'center', marginTop: 6 }}>
            {d.subject}
          </T>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 4 }}>
        <Pill label={d.status} tone={d.status_category === 'resolved' ? 'muted' : 'primary'} />
        {d.priority ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.sm, backgroundColor: c.muted }}>
            <PriorityBars priority={d.priority} />
            <T size={12} weight="medium" muted>
              {d.priority}
            </T>
          </View>
        ) : null}
        <Pill label={team ?? 'No team'} tone="muted" />
        <Pill label={assignee ?? 'Unassigned'} tone="muted" />
        {(d.tags ?? []).map((t) => (
          <Pill key={t} label={`#${t}`} tone="muted" />
        ))}
      </View>
      {slaBadges(d).length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 }}>
          {slaBadges(d).map((b) => (
            <SlaChip key={b.label} {...b} />
          ))}
        </View>
      ) : null}
      <T size={12} color={c.primary}>
        Contact & details
      </T>
    </Pressable>
  );
}

export default function ConversationScreen() {
  const { uuid } = useLocalSearchParams<{ uuid: string }>();
  const c = useColors();
  const router = useRouter();
  const qc = useQueryClient();
  const headerHeight = useHeaderHeight();
  const { user } = useAuth();
  const [composerHeight, setComposerHeight] = useState(60);
  const extra = useSharedValue(0);

  const conv = useQuery({ queryKey: ['conversation', uuid], queryFn: () => api<Conversation>(`/api/v1/conversations/${uuid}`) });
  const msgs = useInfiniteQuery({
    queryKey: ['messages', uuid],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api<Page<Message>>(`/api/v1/conversations/${uuid}/messages`, { query: { page: pageParam, page_size: 30 } }),
    getNextPageParam: (last) => (last.page < last.total_pages ? last.page + 1 : undefined),
  });
  // API pages are newest first; the composer wants that order, the list wants oldest first.
  const messages = useMemo(() => msgs.data?.pages.flatMap((p) => p.results) ?? [], [msgs.data]);
  const thread = useMemo(() => [...messages].reverse(), [messages]);
  const chatRef = useRef<any>(null);
  const opened = useRef(false);
  const nearBottom = useRef(true);
  const justSent = useRef(false);

  // Open at the newest message; afterwards follow new messages when at the bottom or after sending.
  const scrollToEnd = useCallback((animated: boolean) => {
    requestAnimationFrame(() => chatRef.current?.scrollToEnd({ animated }));
  }, []);
  useEffect(() => {
    if (!thread.length) return;
    if (!opened.current) {
      opened.current = true;
      setTimeout(() => chatRef.current?.scrollToEnd({ animated: false }), 50);
    } else if (justSent.current || nearBottom.current) {
      justSent.current = false;
      scrollToEnd(true);
    }
  }, [thread.length, scrollToEnd]);
  // Drafts are shared with the web app; the composer starts from this conversation's draft.
  const drafts = useQuery({ queryKey: ['drafts'], queryFn: () => api<Draft[]>('/api/v1/drafts'), staleTime: 0 });
  const draft = drafts.data?.find((x) => x.conversation_uuid === uuid && x.type === 'reply') ?? drafts.data?.find((x) => x.conversation_uuid === uuid);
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

  const onComposerHeight = useCallback(
    (h: number) => {
      setComposerHeight(h);
      extra.set(Math.max(0, h - 60));
    },
    [extra],
  );

  async function act(fn: () => Promise<unknown>) {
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
  const toggleTag = (name: string, on: boolean) =>
    act(() => api(`/api/v1/conversations/${uuid}/tags`, { method: 'POST', body: { tags: [name], action: on ? 'remove_tags' : 'add_tags' } }));

  const d = conv.data;
  const assignee = agents?.find((a) => a.id === d?.assigned_user_id);
  const team = teams?.find((t) => t.id === d?.assigned_team_id);
  const resolved = d?.status_category === 'resolved';
  const mine = d?.assigned_user_id === user?.id;

  const renderScroll = useCallback((props: ScrollViewProps) => <ChatScroll {...props} extra={extra} chatRef={chatRef} />, [extra]);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Stack.Screen
        options={{
          headerShown: true,
          headerTransparent: Platform.OS === 'ios',
          headerStyle: Platform.OS === 'ios' ? undefined : { backgroundColor: c.background },
          headerShadowVisible: false,
          headerTintColor: c.primary,
          headerBackButtonDisplayMode: 'minimal',
          title: d ? fullName(d.contact) : '',
          headerTitleStyle: { fontFamily: fonts.semibold, color: c.foreground },
        }}
      />
      {d ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Menu icon="ellipsis" title={`#${d.reference_number}`}>
            {mine ? (
              <Stack.Toolbar.MenuAction icon="person.crop.circle.badge.xmark" onPress={() => act(() => put('/assignee/user/remove'))}>
                Unassign me
              </Stack.Toolbar.MenuAction>
            ) : (
              <Stack.Toolbar.MenuAction icon="person.crop.circle.badge.checkmark" onPress={() => act(() => put('/assignee/user', { assignee_id: user!.id }))}>
                Assign to me
              </Stack.Toolbar.MenuAction>
            )}
            {resolved ? (
              <Stack.Toolbar.MenuAction icon="arrow.uturn.backward.circle" onPress={() => act(() => put('/status', { status: 'Open' }))}>
                Reopen
              </Stack.Toolbar.MenuAction>
            ) : (
              <Stack.Toolbar.MenuAction icon="checkmark.circle" onPress={() => act(() => put('/status', { status: 'Resolved' }))}>
                Resolve
              </Stack.Toolbar.MenuAction>
            )}
            <Stack.Toolbar.Menu icon="moon.zzz" title="Snooze">
              {SNOOZE.map((s) => (
                <Stack.Toolbar.MenuAction key={s.key} onPress={() => act(() => put('/status', { status: 'Snoozed', snoozed_until: s.key }))}>
                  {s.label}
                </Stack.Toolbar.MenuAction>
              ))}
              <Stack.Toolbar.MenuAction icon="calendar" onPress={() => router.push({ pathname: '/conversation/[uuid]/snooze', params: { uuid } })}>
                Pick a time…
              </Stack.Toolbar.MenuAction>
            </Stack.Toolbar.Menu>
            <Stack.Toolbar.Menu icon="flag" title="Status">
              {(statuses ?? [])
                .filter((s) => s.name !== 'Snoozed')
                .map((s) => (
                  <Stack.Toolbar.MenuAction key={s.id} isOn={s.name === d.status} onPress={() => act(() => put('/status', { status: s.name }))}>
                    {s.name}
                  </Stack.Toolbar.MenuAction>
                ))}
            </Stack.Toolbar.Menu>
            <Stack.Toolbar.Menu icon="chart.bar" title="Priority">
              {(priorities ?? []).map((p) => (
                <Stack.Toolbar.MenuAction key={p.id} isOn={p.name === d.priority} onPress={() => act(() => put('/priority', { priority: p.name }))}>
                  {p.name}
                </Stack.Toolbar.MenuAction>
              ))}
            </Stack.Toolbar.Menu>
            <Stack.Toolbar.Menu icon="person.3" title="Team">
              <Stack.Toolbar.MenuAction isOn={!d.assigned_team_id} onPress={() => act(() => put('/assignee/team/remove'))}>
                No team
              </Stack.Toolbar.MenuAction>
              {(teams ?? []).map((t) => (
                <Stack.Toolbar.MenuAction key={t.id} isOn={t.id === d.assigned_team_id} onPress={() => act(() => put('/assignee/team', { assignee_id: t.id }))}>
                  {`${t.emoji ?? ''} ${t.name}`.trim()}
                </Stack.Toolbar.MenuAction>
              ))}
            </Stack.Toolbar.Menu>
            <Stack.Toolbar.Menu icon="person" title="Assign to">
              <Stack.Toolbar.MenuAction isOn={!d.assigned_user_id} onPress={() => act(() => put('/assignee/user/remove'))}>
                Unassigned
              </Stack.Toolbar.MenuAction>
              {(agents ?? [])
                .filter((a) => a.enabled)
                .map((a) => (
                  <Stack.Toolbar.MenuAction key={a.id} isOn={a.id === d.assigned_user_id} subtitle={a.email ?? undefined} onPress={() => act(() => put('/assignee/user', { assignee_id: a.id }))}>
                    {fullName(a)}
                  </Stack.Toolbar.MenuAction>
                ))}
            </Stack.Toolbar.Menu>
            <Stack.Toolbar.Menu icon="tag" title="Tags">
              {(tags ?? []).map((t) => {
                const on = !!d.tags?.includes(t.name);
                return (
                  <Stack.Toolbar.MenuAction key={t.id} isOn={on} unstable_keepPresented onPress={() => toggleTag(t.name, on)}>
                    {t.name}
                  </Stack.Toolbar.MenuAction>
                );
              })}
            </Stack.Toolbar.Menu>
            <Stack.Toolbar.MenuAction icon="person.text.rectangle" onPress={() => router.push({ pathname: '/conversation/[uuid]/contact', params: { uuid } })}>
              Contact & details
            </Stack.Toolbar.MenuAction>
            <Stack.Toolbar.MenuAction
              icon="envelope.badge"
              onPress={() =>
                act(async () => {
                  await put('/mark-unread');
                  router.back();
                })
              }>
              Mark as unread
            </Stack.Toolbar.MenuAction>
          </Stack.Toolbar.Menu>
        </Stack.Toolbar>
      ) : null}

      {conv.isError ? (
        <View style={{ paddingTop: headerHeight }}>
          <Empty icon="alert-circle" title="Couldn't open this conversation" subtitle={(conv.error as Error).message} />
        </View>
      ) : (
        <KeyboardGestureArea interpolator="ios" offset={composerHeight} textInputNativeID={COMPOSER_INPUT_ID} style={{ flex: 1 }}>
          <FlatList
            data={thread}
            keyExtractor={(m) => m.uuid}
            renderItem={({ item }) => (
              <MessageBubble
                m={item}
                channel={d?.inbox_channel ?? ''}
                onRetry={(m) => act(() => put(`/messages/${m.uuid}/retry`))}
                onDelete={(m) => act(() => api(`/api/v1/conversations/${uuid}/messages/${m.uuid}`, { method: 'DELETE' }))}
              />
            )}
            renderScrollComponent={renderScroll}
            // Under the glass header at the top, clear of the floating composer at the bottom.
            contentContainerStyle={{ paddingTop: headerHeight + 8, paddingBottom: composerHeight + 8 }}
            // Keeps the view steady when older pages are prepended at the top.
            maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
            onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
              const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
              nearBottom.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 160;
              // Near the top: load older messages.
              if (opened.current && contentOffset.y < 300 && msgs.hasNextPage && !msgs.isFetchingNextPage) msgs.fetchNextPage();
            }}
            scrollEventThrottle={64}
            ListHeaderComponent={
              msgs.hasNextPage || msgs.isLoading ? (
                <ActivityIndicator style={{ margin: 20 }} color={c.primary} />
              ) : d ? (
                <ThreadHeader d={d} assignee={assignee ? fullName(assignee) : undefined} team={team ? `${team.emoji ?? ''} ${team.name}`.trim() : undefined} onContact={() => router.push({ pathname: '/conversation/[uuid]/contact', params: { uuid } })} />
              ) : null
            }
          />
          {d && !drafts.isLoading ? (
            <Composer
              key={uuid}
              draft={draft}
              conv={d}
              messages={messages}
              onHeight={onComposerHeight}
              onSent={() => {
                justSent.current = true;
              }}
            />
          ) : null}
        </KeyboardGestureArea>
      )}
    </View>
  );
}
