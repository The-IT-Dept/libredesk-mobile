import DateTimePicker from '@react-native-community/datetimepicker';
import { useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, ScrollView, View } from 'react-native';

import { Button, T } from '@/components/ui';
import { api } from '@/lib/api';
import { useColors } from '@/lib/theme';

// Libredesk snoozes for a Go duration ("90m"), so a picked time becomes minutes from now.
function minutesUntil(when: Date, now: number) {
  return Math.max(1, Math.round((when.getTime() - now) / 60000));
}

function tomorrowNine() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return d;
}

export default function Snooze() {
  const { uuid } = useLocalSearchParams<{ uuid: string }>();
  const c = useColors();
  const router = useRouter();
  const qc = useQueryClient();
  const [when, setWhen] = useState(tomorrowNine);
  const [busy, setBusy] = useState(false);

  async function snooze() {
    setBusy(true);
    try {
      await api(`/api/v1/conversations/${uuid}/status`, { method: 'PUT', body: { status: 'Snoozed', snoozed_until: `${minutesUntil(when, Date.now())}m` } });
      qc.invalidateQueries({ queryKey: ['conversation', uuid] });
      qc.invalidateQueries({ queryKey: ['lists'] });
      router.back();
    } catch (e) {
      Alert.alert('Could not snooze', (e as Error).message);
      setBusy(false);
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: 'Snooze until' }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, gap: 16 }}>
        <View style={{ alignItems: 'center' }}>
          <DateTimePicker
            value={when}
            mode="datetime"
            display={Platform.OS === 'ios' ? 'inline' : 'default'}
            minimumDate={new Date()}
            minuteInterval={5}
            accentColor={c.primary}
            onChange={(_e, d) => d && setWhen(d)}
          />
        </View>
        <T muted style={{ textAlign: 'center' }}>
          {when.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
        </T>
        <Button label="Snooze" icon="moon" onPress={snooze} loading={busy} />
      </ScrollView>
    </>
  );
}
