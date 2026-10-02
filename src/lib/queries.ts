import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import { api, type Page } from './api';
import type { ConversationListItem, Named, Person } from './types';

export type ListSource =
  | { kind: 'assigned' }
  | { kind: 'unassigned' }
  | { kind: 'all' }
  | { kind: 'mentioned' }
  | { kind: 'team'; id: number }
  | { kind: 'view'; id: number };

export type StatusFilter = 'open' | 'snoozed' | 'done';

function endpoint(src: ListSource) {
  switch (src.kind) {
    case 'team':
      return `/api/v1/teams/${src.id}/conversations/unassigned`;
    case 'view':
      return `/api/v1/views/${src.id}/conversations`;
    default:
      return `/api/v1/conversations/${src.kind}`;
  }
}

export function useStatuses() {
  return useQuery({ queryKey: ['statuses'], queryFn: () => api<Named[]>('/api/v1/statuses'), staleTime: 300_000 });
}

export function usePriorities() {
  return useQuery({ queryKey: ['priorities'], queryFn: () => api<Named[]>('/api/v1/priorities'), staleTime: 300_000 });
}

export function useTeams() {
  return useQuery({ queryKey: ['teams'], queryFn: () => api<Named[]>('/api/v1/teams/compact'), staleTime: 300_000 });
}

export function useAgents() {
  return useQuery({
    queryKey: ['agents'],
    queryFn: () => api<(Person & { id: number; enabled: boolean })[]>('/api/v1/agents/compact', { query: { type: 'agent' } }),
    staleTime: 300_000,
  });
}

export function useTags() {
  return useQuery({ queryKey: ['tags'], queryFn: () => api<Named[]>('/api/v1/tags'), staleTime: 300_000 });
}

// Status filter for list endpoints (shared views carry their own filters, so they get none).
function statusFilter(filter: StatusFilter, statuses: Named[] | undefined) {
  if (!statuses) return undefined;
  const ids = statuses
    .filter((s) =>
      filter === 'done' ? s.category === 'resolved' : filter === 'snoozed' ? s.name === 'Snoozed' : s.category !== 'resolved' && s.name !== 'Snoozed',
    )
    .map((s) => String(s.id));
  return JSON.stringify([{ model: 'conversations', field: 'status_id', operator: 'in', value: JSON.stringify(ids) }]);
}

export function useConversationList(src: ListSource, filter: StatusFilter) {
  const { data: statuses } = useStatuses();
  const filters = src.kind === 'view' ? undefined : statusFilter(filter, statuses);
  return useInfiniteQuery({
    queryKey: ['lists', src.kind, 'id' in src ? src.id : 0, src.kind === 'view' ? 'view' : filter],
    enabled: src.kind === 'view' || !!statuses,
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      api<Page<ConversationListItem>>(endpoint(src), {
        query: { page: pageParam, page_size: 25, order_by: 'conversations.last_message_at', order: 'desc', filters },
      }),
    getNextPageParam: (last) => (last.page < last.total_pages ? last.page + 1 : undefined),
  });
}

export function useSidebarCounts() {
  return useQuery({
    queryKey: ['counts'],
    queryFn: () => api<{ assigned: number; mentioned: number; unassigned: number; all: number; views: Record<string, number> }>('/api/v1/conversations/sidebar-counts'),
    refetchInterval: 60_000,
  });
}
