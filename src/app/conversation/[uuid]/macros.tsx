import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';

import { Empty, Icon, T } from '@/components/ui';
import { api } from '@/lib/api';
import { composerBus } from '@/lib/composer-bus';
import { htmlToText } from '@/lib/format';
import { useColors } from '@/lib/theme';

type Action = { type: string; value: string[] };

// Native form sheet listing the macros visible to this agent. A macro with text goes into the
// composer (its actions run on send); one without text is applied straight away.
export default function Macros() {
  const { uuid, view } = useLocalSearchParams<{ uuid: string; view?: string }>();
  const c = useColors();
  const router = useRouter();
  const qc = useQueryClient();
  const [busy, setBusy] = useState<number | null>(null);
  const macros = useQuery({
    queryKey: ['macros', view],
    queryFn: () => api<{ id: number; name: string; has_message_content: boolean }[]>('/api/v1/macros/search', { query: { q: '', view: view ?? 'replying' } }),
  });

  async function pick(id: number) {
    setBusy(id);
    try {
      const m = await api<{ id: number; message_content: string; actions: Action[] }>(`/api/v1/macros/${id}`);
      const actions = (m.actions ?? []).map((a) => ({ type: a.type, value: a.value }));
      if (m.message_content) {
        composerBus.emit(uuid, { id: m.id, text: htmlToText(m.message_content), actions });
      } else if (actions.length) {
        await api(`/api/v1/conversations/${uuid}/macros/${m.id}/apply`, { method: 'POST', body: actions, raw: true });
        qc.invalidateQueries({ queryKey: ['conversation', uuid] });
        qc.invalidateQueries({ queryKey: ['messages', uuid] });
      }
      router.back();
    } catch (e) {
      Alert.alert('Macro failed', (e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: 'Macros' }} />
      <FlatList
        data={macros.data ?? []}
        keyExtractor={(m) => String(m.id)}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingVertical: 8 }}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => pick(item.id)}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 14, opacity: pressed ? 0.6 : 1 })}>
            <Icon name="zap" color={c.primary} />
            <View style={{ flex: 1 }}>
              <T>{item.name}</T>
              <T size={12} muted>
                {item.has_message_content ? 'Inserts text, actions run on send' : 'Runs its actions now'}
              </T>
            </View>
            {busy === item.id ? <ActivityIndicator color={c.primary} /> : null}
          </Pressable>
        )}
        ItemSeparatorComponent={() => <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border, marginLeft: 52 }} />}
        ListEmptyComponent={macros.isLoading ? <ActivityIndicator style={{ marginTop: 32 }} color={c.primary} /> : <Empty icon="zap" title="No macros" />}
      />
    </>
  );
}
