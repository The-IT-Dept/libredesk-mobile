import { useQuery } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';

import { NavList } from '@/components/nav-list';
import { Empty } from '@/components/ui';
import { api } from '@/lib/api';
import { useSidebarCounts } from '@/lib/queries';

type View = { id: number; name: string };

export default function Views() {
  const router = useRouter();
  const shared = useQuery({ queryKey: ['views', 'shared'], queryFn: () => api<View[]>('/api/v1/views/shared') });
  const mine = useQuery({ queryKey: ['views', 'me'], queryFn: () => api<View[]>('/api/v1/views/me').catch(() => []) });
  const { data: counts } = useSidebarCounts();
  const item = (v: View) => ({
    key: String(v.id),
    label: v.name,
    icon: 'filter' as const,
    count: counts?.views?.[String(v.id)],
    onPress: () => router.push({ pathname: '/views/list', params: { id: String(v.id), title: v.name } }),
  });
  return (
    <>
      <Stack.Screen options={{ title: 'Views' }} />
      <NavList
        sections={[
          { title: 'Shared views', items: (shared.data ?? []).map(item) },
          { title: 'My views', items: (mine.data ?? []).map(item) },
        ]}
        footer={!shared.isLoading && !shared.data?.length && !mine.data?.length ? <Empty icon="filter" title="No views yet" /> : null}
      />
    </>
  );
}
