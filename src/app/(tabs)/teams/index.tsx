import { Stack, useRouter } from 'expo-router';

import { NavList } from '@/components/nav-list';
import { can, useAuth } from '@/lib/auth';
import { useSidebarCounts } from '@/lib/queries';

export default function Teams() {
  const router = useRouter();
  const { user } = useAuth();
  const { data: counts } = useSidebarCounts();
  const open = (kind: string, id: number, title: string) => router.push({ pathname: '/teams/list', params: { kind, id: String(id), title } });
  return (
    <>
      <Stack.Screen options={{ title: 'Teams' }} />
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
        ]}
      />
    </>
  );
}
