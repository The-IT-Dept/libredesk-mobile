import { NativeTabs } from 'expo-router/unstable-native-tabs';

import { useSidebarCounts } from '@/lib/queries';
import { useColors } from '@/lib/theme';

export default function Tabs() {
  const c = useColors();
  const { data: counts } = useSidebarCounts();
  return (
    <NativeTabs tintColor={c.primary} minimizeBehavior="onScrollDown">
      <NativeTabs.Trigger name="mine">
        <NativeTabs.Trigger.Label>Mine</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'tray', selected: 'tray.fill' }} md="inbox" />
        {counts?.assigned ? <NativeTabs.Trigger.Badge>{String(counts.assigned)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="teams">
        <NativeTabs.Trigger.Label>Teams</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.3', selected: 'person.3.fill' }} md="groups" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="views">
        <NativeTabs.Trigger.Label>Views</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'line.3.horizontal.decrease.circle', selected: 'line.3.horizontal.decrease.circle.fill' }} md="filter_list" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="me">
        <NativeTabs.Trigger.Label>Me</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} md="account_circle" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="search" role="search">
        <NativeTabs.Trigger.Label>Search</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="magnifyingglass" md="search" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
