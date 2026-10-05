import { useQueryClient, type InfiniteData } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { Stack, useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, RefreshControl, StyleSheet, View, useWindowDimensions } from 'react-native';

import { api, type Page } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fullName, relativeTime, slaBadges } from '@/lib/format';
import { SORTS, useConversationList, useTeams, type ListSource, type SortKey, type StatusFilter } from '@/lib/queries';
import { radius, useColors } from '@/lib/theme';
import type { ConversationListItem } from '@/lib/types';
import { ConversationView } from './conversation-view';
import Animated, { LinearTransition, SlideOutLeft, SlideOutRight } from 'react-native-reanimated';

import { SwipeRow, closeOpenRow, type SwipeAction } from './swipe-row';
import { Avatar, ChannelIcon, Empty, Icon, PriorityBars, Sheet, SlaChip, T } from './ui';

export function Row({ item, onPress, onLongPress, selecting, selected }: { item: ConversationListItem; onPress: () => void; onLongPress?: () => void; selecting?: boolean; selected?: boolean }) {
  const c = useColors();
  const unread = (item.unread_message_count ?? 0) > 0;
  const sla = slaBadges(item);
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: selected ? c.primary + '18' : pressed ? c.accent : 'transparent' })}>
      {selecting ? (
        <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: selected ? c.primary : c.input, backgroundColor: selected ? c.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
          {selected ? <Icon name="check" size={14} color={c.primaryForeground} /> : null}
        </View>
      ) : null}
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
        {item.subject ? (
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
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <T size={11} muted numberOfLines={1}>
            #{item.reference_number} · {item.inbox_name}
          </T>
          {sla.slice(0, 2).map((b) => (
            <SlaChip key={b.label} {...b} />
          ))}
        </View>
      </View>
    </Pressable>
  );
}

const SNOOZE = [
  { key: '1h', label: '1 hour' },
  { key: '4h', label: '4 hours' },
  { key: '24h', label: 'Tomorrow' },
  { key: '168h', label: 'Next week' },
];

const FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'open', label: 'Open' },
  { key: 'snoozed', label: 'Snoozed' },
  { key: 'done', label: 'Done' },
];

export function ConversationList({ source, setBadge }: { source: ListSource; setBadge?: boolean }) {
  const c = useColors();
  const router = useRouter();
  const qc = useQueryClient();
  const { user } = useAuth();
  const { data: teams } = useTeams();
  const [filter, setFilter] = useState<StatusFilter>('open');
  const [sort, setSort] = useState<SortKey>('newest');
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sheet, setSheet] = useState<null | 'bulk' | 'team'>(null);
  const [snoozing, setSnoozing] = useState<string | null>(null);
  // A row a swipe action takes out of this list: it slides out that way, then the list closes up.
  const [leaving, setLeaving] = useState<{ uuid: string; to: 'left' | 'right' } | null>(null);
  // The refresh spinner is only for pull-to-refresh, not background refetches.
  const [pulling, setPulling] = useState(false);
  const [working, setWorking] = useState(false);
  const q = useConversationList(source, filter, sort);
  const items = useMemo(() => q.data?.pages.flatMap((p) => p.results) ?? [], [q.data]);
  const ios = Platform.OS === 'ios';
  // iPad / wide screens: list on the left, the open conversation on the right.
  const { width } = useWindowDimensions();
  const wide = width >= 768;
  const [current, setCurrent] = useState<string | null>(null);

  // The app icon badge counts unread conversations assigned to me.
  useEffect(() => {
    if (setBadge && filter === 'open' && q.data) {
      Notifications.setBadgeCountAsync(items.filter((i) => i.unread_message_count > 0).length).catch(() => {});
    }
  }, [setBadge, filter, q.data, items]);

  function toggle(uuid: string) {
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(uuid)) n.delete(uuid);
      else n.add(uuid);
      return n;
    });
  }
  function startSelecting(uuid?: string) {
    Haptics.selectionAsync().catch(() => {});
    setSelecting(true);
    setSelected(new Set(uuid ? [uuid] : []));
  }
  function stopSelecting() {
    setSelecting(false);
    setSelected(new Set());
  }

  // Bulk actions run per conversation (Libredesk has no bulk endpoint).
  async function bulk(path: string, body?: unknown) {
    setSheet(null);
    setWorking(true);
    const uuids = [...selected];
    const results = await Promise.allSettled(uuids.map((u) => api(`/api/v1/conversations/${u}${path}`, { method: 'PUT', body })));
    setWorking(false);
    const failed = results.filter((r) => r.status === 'rejected').length;
    if (failed) Alert.alert(`${failed} of ${uuids.length} failed`, (results.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason?.message);
    else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    stopSelecting();
    qc.invalidateQueries({ queryKey: ['lists'] });
    qc.invalidateQueries({ queryKey: ['counts'] });
  }

  // Swipe actions update the list straight away (the row leaves it, or its unread count changes),
  // then refetch in the background.
  function patchLists(fn: (items: ConversationListItem[]) => ConversationListItem[]) {
    qc.setQueriesData<InfiniteData<Page<ConversationListItem>>>({ queryKey: ['lists'] }, (data) =>
      data ? { ...data, pages: data.pages.map((p) => ({ ...p, results: fn(p.results) })) } : data,
    );
  }
  // Removed once the row has re-rendered with its exit animation.
  useEffect(() => {
    if (leaving) patchLists((l) => l.filter((i) => i.uuid !== leaving.uuid));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving]);
  async function swipe(item: ConversationListItem, path: string, body?: unknown, leaves?: 'left' | 'right') {
    if (leaves) setLeaving({ uuid: item.uuid, to: leaves });
    else if (path === '/last-seen') patchLists((l) => l.map((i) => (i.uuid === item.uuid ? { ...i, unread_message_count: 0 } : i)));
    else if (path === '/mark-unread') patchLists((l) => l.map((i) => (i.uuid === item.uuid ? { ...i, unread_message_count: Math.max(1, i.unread_message_count) } : i)));
    try {
      await api(`/api/v1/conversations/${item.uuid}${path}`, { method: 'PUT', body });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      Alert.alert('Update failed', (e as Error).message);
    }
    qc.invalidateQueries({ queryKey: ['lists'] });
    qc.invalidateQueries({ queryKey: ['counts'] });
    qc.invalidateQueries({ queryKey: ['conversation', item.uuid] });
  }

  // Swipe right: read / unread, take (or unassign). Swipe left: resolve (or reopen), snooze.
  function actions(item: ConversationListItem): { leading: SwipeAction[]; trailing: SwipeAction[] } {
    const unread = item.unread_message_count > 0;
    const mine = item.assigned_user_id === user?.id;
    const done = filter === 'done' && source.kind !== 'view';
    return {
      leading: [
        unread
          ? { key: 'read', label: 'Read', icon: 'eye', color: c.primary, onPress: () => swipe(item, '/last-seen') }
          : { key: 'unread', label: 'Unread', icon: 'eye-off', color: c.primary, onPress: () => swipe(item, '/mark-unread') },
        mine
          ? { key: 'unassign', label: 'Unassign', icon: 'user-x', color: '#6B7280', leaves: source.kind === 'assigned', onPress: () => swipe(item, '/assignee/user/remove', undefined, source.kind === 'assigned' ? 'right' : undefined) }
          : { key: 'take', label: 'Take', icon: 'user-check', color: '#6B7280', leaves: source.kind === 'unassigned', onPress: () => swipe(item, '/assignee/user', { assignee_id: user!.id }, source.kind === 'unassigned' ? 'right' : undefined) },
      ],
      trailing: [
        done
          ? { key: 'reopen', label: 'Reopen', icon: 'rotate-ccw', color: c.primary, leaves: true, onPress: () => swipe(item, '/status', { status: 'Open' }, 'left') }
          : { key: 'resolve', label: 'Resolve', icon: 'check-circle', color: c.success, leaves: true, onPress: () => swipe(item, '/status', { status: 'Resolved' }, 'left') },
        { key: 'snooze', label: 'Snooze', icon: 'moon', color: c.warning, onPress: () => setSnoozing(item.uuid) },
      ],
    };
  }

  const n = selected.size;
  const toolbars = !ios ? null : selecting ? (
    <>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button onPress={stopSelecting} variant="done">
          Done
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
      {/* Bottom Liquid Glass toolbar with the bulk actions. */}
      <Stack.Toolbar>
        <Stack.Toolbar.Button icon="person.crop.circle.badge.checkmark" disabled={!n || working} onPress={() => bulk('/assignee/user', { assignee_id: user!.id })} />
        <Stack.Toolbar.Spacer />
        <Stack.Toolbar.Menu icon="person.3" disabled={!n || working} title="Move to team">
          {(teams ?? []).map((t) => (
            <Stack.Toolbar.MenuAction key={t.id} onPress={() => bulk('/assignee/team', { assignee_id: t.id })}>
              {`${t.emoji ?? ''} ${t.name}`.trim()}
            </Stack.Toolbar.MenuAction>
          ))}
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Spacer />
        <Stack.Toolbar.Menu icon="moon.zzz" disabled={!n || working} title="Snooze">
          {[
            ['4h', '4 hours'],
            ['24h', 'Tomorrow'],
            ['168h', 'Next week'],
          ].map(([k, l]) => (
            <Stack.Toolbar.MenuAction key={k} onPress={() => bulk('/status', { status: 'Snoozed', snoozed_until: k })}>
              {l}
            </Stack.Toolbar.MenuAction>
          ))}
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Spacer />
        <Stack.Toolbar.Button icon="checkmark.circle" variant="prominent" disabled={!n || working} onPress={() => bulk('/status', { status: 'Resolved' })} />
      </Stack.Toolbar>
    </>
  ) : (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Menu icon={filter === 'open' && sort === 'newest' ? 'line.3.horizontal.decrease.circle' : 'line.3.horizontal.decrease.circle.fill'} title="List">
        <Stack.Toolbar.MenuAction icon="checkmark.circle" onPress={() => startSelecting()}>
          Select
        </Stack.Toolbar.MenuAction>
        {source.kind !== 'view' ? (
          <Stack.Toolbar.Menu inline title="Show">
            {FILTERS.map((f) => (
              <Stack.Toolbar.MenuAction key={f.key} isOn={filter === f.key} onPress={() => setFilter(f.key)}>
                {f.label}
              </Stack.Toolbar.MenuAction>
            ))}
          </Stack.Toolbar.Menu>
        ) : null}
        <Stack.Toolbar.Menu icon="arrow.up.arrow.down" title="Sort">
          {(Object.keys(SORTS) as SortKey[]).map((k) => (
            <Stack.Toolbar.MenuAction key={k} isOn={sort === k} onPress={() => setSort(k)}>
              {SORTS[k].label}
            </Stack.Toolbar.MenuAction>
          ))}
        </Stack.Toolbar.Menu>
      </Stack.Toolbar.Menu>
    </Stack.Toolbar>
  );

  const header = ios ? (
    selecting ? (
      <T size={13} muted style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
        {n ? `${n} selected` : 'Tap conversations to select them'}
      </T>
    ) : filter !== 'open' || sort !== 'newest' ? (
      <T size={13} muted style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
        {source.kind !== 'view' ? `${FILTERS.find((f) => f.key === filter)?.label} · ` : ''}
        {SORTS[sort].label}
      </T>
    ) : null
  ) : (
    <View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 16, paddingVertical: 8, flexWrap: 'wrap' }}>
      {(source.kind === 'view' ? [] : FILTERS).map((f) => (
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
      {selecting ? (
        <Pressable onPress={() => setSheet('bulk')} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.full, backgroundColor: c.primary }}>
          <T size={13} weight="medium" color={c.primaryForeground}>
            Actions ({n})
          </T>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <>
      {toolbars}
      <View style={{ flex: 1, flexDirection: 'row' }}>
      <Animated.FlatList
        data={items}
        extraData={leaving}
        keyExtractor={(i) => i.uuid}
        itemLayoutAnimation={LinearTransition.duration(220)}
        contentInsetAdjustmentBehavior="automatic"
        style={wide ? { width: 380, flexGrow: 0, backgroundColor: c.background } : { backgroundColor: c.background }}
        ListHeaderComponent={header}
        renderItem={({ item }) => (
          <Animated.View exiting={leaving?.uuid === item.uuid ? (leaving.to === 'left' ? SlideOutLeft : SlideOutRight).duration(220) : undefined}>
            <SwipeRow {...actions(item)} enabled={!selecting} background={c.background}>
              <Row
                item={item}
                selecting={selecting}
                selected={selected.has(item.uuid) || (wide && current === item.uuid)}
                onLongPress={() => (selecting ? toggle(item.uuid) : startSelecting(item.uuid))}
                onPress={() => {
                  if (closeOpenRow()) return;
                  if (selecting) toggle(item.uuid);
                  else if (wide) setCurrent(item.uuid);
                  else router.push({ pathname: '/conversation/[uuid]', params: { uuid: item.uuid } });
                }}
              />
            </SwipeRow>
          </Animated.View>
        )}
        onScrollBeginDrag={() => closeOpenRow()}
        ItemSeparatorComponent={() => <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border, marginLeft: selecting ? 102 : 68 }} />}
        onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
        onEndReachedThreshold={0.4}
        refreshControl={
          <RefreshControl
            refreshing={pulling}
            onRefresh={async () => {
              setPulling(true);
              await q.refetch().catch(() => {});
              setPulling(false);
            }}
            tintColor={c.primary}
          />
        }
        ListEmptyComponent={
          q.isLoading ? (
            <ActivityIndicator style={{ marginTop: 48 }} color={c.primary} />
          ) : q.isError ? (
            <Empty icon="wifi-off" title="Couldn't load conversations" subtitle={(q.error as Error).message} />
          ) : (
            <Empty title="Nothing here" subtitle={filter === 'open' ? "You're all caught up." : undefined} />
          )
        }
        ListFooterComponent={q.isFetchingNextPage || working ? <ActivityIndicator style={{ margin: 16 }} color={c.primary} /> : null}
      />
      {wide ? (
        <View style={{ flex: 1, borderLeftWidth: StyleSheet.hairlineWidth, borderColor: c.border }}>
          {current ? <ConversationView key={current} uuid={current} embedded /> : <Empty icon="message-square" title="Select a conversation" />}
        </View>
      ) : null}
      </View>
      {/* Android: bulk actions in a sheet. */}
      <Sheet
        visible={sheet === 'bulk'}
        title={`${n} selected`}
        onClose={() => setSheet(null)}
        onSelect={(k) => {
          if (k === 'me') bulk('/assignee/user', { assignee_id: user!.id });
          else if (k === 'resolve') bulk('/status', { status: 'Resolved' });
          else if (k === 'team') setSheet('team');
          else stopSelecting();
        }}
        options={[
          { key: 'me', label: 'Assign to me', icon: 'user-check' },
          { key: 'resolve', label: 'Resolve', icon: 'check-circle' },
          { key: 'team', label: 'Move to team…', icon: 'users' },
          { key: 'cancel', label: 'Cancel selection', icon: 'x' },
        ]}
      />
      <Sheet
        visible={!!snoozing}
        title="Snooze until"
        onClose={() => setSnoozing(null)}
        onSelect={(k) => {
          const item = items.find((i) => i.uuid === snoozing);
          setSnoozing(null);
          if (k === 'pick') router.push({ pathname: '/conversation/[uuid]/snooze', params: { uuid: snoozing! } });
          else if (item) swipe(item, '/status', { status: 'Snoozed', snoozed_until: k }, 'left');
        }}
        options={[...SNOOZE, { key: 'pick', label: 'Pick a time…' }].map((s) => ({ key: s.key, label: s.label, icon: s.key === 'pick' ? 'calendar' : 'moon' }))}
      />
      <Sheet
        visible={sheet === 'team'}
        title="Move to team"
        onClose={() => setSheet(null)}
        onSelect={(k) => bulk('/assignee/team', { assignee_id: Number(k) })}
        options={(teams ?? []).map((t) => ({ key: String(t.id), label: `${t.emoji ?? ''} ${t.name}`.trim() }))}
      />
    </>
  );
}
