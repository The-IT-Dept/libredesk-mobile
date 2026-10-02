import { NativeTabs } from 'expo-router/unstable-native-tabs';

import { useSidebarCounts } from '@/lib/queries';
import { fonts, useColors } from '@/lib/theme';

export default function Tabs() {
  const c = useColors();
  const { data: counts } = useSidebarCounts();
  return (
    <NativeTabs tintColor={c.primary} labelStyle={{ fontFamily: fonts.medium }}>
      <NativeTabs.Trigger name="mine">
        <NativeTabs.Trigger.Label>Mine</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="tray.full" md="inbox" />
        {counts?.assigned ? <NativeTabs.Trigger.Badge>{String(counts.assigned)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="teams">
        <NativeTabs.Trigger.Label>Teams</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="person.3" md="groups" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="views">
        <NativeTabs.Trigger.Label>Views</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="line.3.horizontal.decrease.circle" md="filter_list" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="me">
        <NativeTabs.Trigger.Label>Me</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="person.crop.circle" md="account_circle" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
