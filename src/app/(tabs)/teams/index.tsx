import { useQuery } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';

import { NavList } from '@/components/nav-list';
import { api } from '@/lib/api';
import { can, useAuth } from '@/lib/auth';
import { useSidebarCounts } from '@/lib/queries';

type View = { id: number; name: string };

// Every way into conversations other than "Mine": team queues, the catch-alls, and saved views.
export default function Inboxes() {
  const router = useRouter();
  const { user } = useAuth();
  const { data: counts } = useSidebarCounts();
  const shared = useQuery({ queryKey: ['views', 'shared'], queryFn: () => api<View[]>('/api/v1/views/shared') });
  const mine = useQuery({ queryKey: ['views', 'me'], queryFn: () => api<View[]>('/api/v1/views/me').catch(() => []) });
  const open = (kind: string, id: number, title: string) => router.push({ pathname: '/teams/list', params: { kind, id: String(id), title } });
  const view = (v: View) => ({
    key: `v${v.id}`,
    label: v.name,
    icon: 'filter' as const,
    count: counts?.views?.[String(v.id)],
    onPress: () => router.push({ pathname: '/teams/view', params: { id: String(v.id), title: v.name } }),
  });
  return (
    <>
      <Stack.Screen options={{ title: 'Inboxes' }} />
      <NavList
        sections={[
          {
            title: 'Team queues (waiting to be picked up)',
            items: (user?.teams ?? []).map((t) => ({ key: `t${t.id}`, label: t.name, emoji: t.emoji, onPress: () => open('team', t.id, t.name) })),
          },
          {
            title: 'Everything',
            items: [
              ...(can(user, 'conversations:read_unassigned')
                ? [{ key: 'u', label: 'Unassigned', icon: 'user-x' as const, count: counts?.unassigned, onPress: () => open('unassigned', 0, 'Unassigned') }]
                : []),
              { key: 'm', label: 'Mentions', icon: 'at-sign' as const, count: counts?.mentioned, onPress: () => open('mentioned', 0, 'Mentions') },
              ...(can(user, 'conversations:read_all')
                ? [{ key: 'a', label: 'All conversations', icon: 'layers' as const, count: counts?.all, onPress: () => open('all', 0, 'All conversations') }]
                : []),
            ],
          },
          { title: 'Shared views', items: (shared.data ?? []).map(view) },
          { title: 'My views', items: (mine.data ?? []).map(view) },
        ]}
      />
    </>
  );
}
