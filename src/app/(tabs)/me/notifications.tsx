import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { T } from '@/components/ui';
import { getPrefs, PREF_LABELS, setPrefs, type Pref } from '@/lib/notification-prefs';
import { radius, useColors } from '@/lib/theme';

// Push toggles per notification type (Libredesk's preference matrix, push channel).
export default function NotificationSettings() {
  const c = useColors();
  const qc = useQueryClient();
  const prefs = useQuery({ queryKey: ['notification-prefs'], queryFn: getPrefs });
  const push = (prefs.data ?? []).filter((p) => p.channel === 'push');

  async function toggle(p: Pref, enabled: boolean) {
    qc.setQueryData<Pref[]>(['notification-prefs'], (all) => all?.map((x) => (x === p ? { ...x, enabled } : x)));
    try {
      await setPrefs([{ ...p, enabled }]);
    } catch (e) {
      Alert.alert('Could not update', (e as Error).message);
      qc.invalidateQueries({ queryKey: ['notification-prefs'] });
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: 'Notifications', headerLargeTitle: false }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.background }} contentContainerStyle={{ padding: 16, gap: 8 }}>
        <T size={13} muted style={{ marginHorizontal: 4, marginBottom: 4 }}>
          Push notifications to this phone. They also apply to any other device you&apos;re signed in on.
        </T>
        {prefs.isLoading ? <ActivityIndicator color={c.primary} style={{ marginTop: 24 }} /> : null}
        <View style={{ backgroundColor: c.card, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, overflow: 'hidden' }}>
          {push.map((p, i) => {
            const label = PREF_LABELS[p.notification_type] ?? { title: p.notification_type.replace(/_/g, ' ') };
            return (
              <View
                key={p.notification_type}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: c.border }}>
                <View style={{ flex: 1 }}>
                  <T>{label.title}</T>
                  {label.hint ? (
                    <T size={12} muted>
                      {label.hint}
                    </T>
                  ) : null}
                </View>
                <Switch value={p.enabled} onValueChange={(v) => toggle(p, v)} trackColor={{ true: c.primary }} />
              </View>
            );
          })}
        </View>
      </ScrollView>
    </>
  );
}
