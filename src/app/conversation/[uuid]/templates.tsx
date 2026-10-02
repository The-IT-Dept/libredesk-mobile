import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Button, Empty, Icon, T } from '@/components/ui';
import { api } from '@/lib/api';
import type { Conversation } from '@/lib/types';
import { fonts, radius, useColors } from '@/lib/theme';

type Template = { id: number; name: string; language: string; status: string; body_content: string };

// Native form sheet for WhatsApp templates (needed once the 24-hour window has closed).
export default function Templates() {
  const { uuid } = useLocalSearchParams<{ uuid: string }>();
  const c = useColors();
  const router = useRouter();
  const qc = useQueryClient();
  const conv = qc.getQueryData<Conversation>(['conversation', uuid]);
  const templates = useQuery({
    queryKey: ['templates', conv?.inbox_id],
    enabled: !!conv,
    queryFn: () => api<Template[]>('/api/v1/whatsapp/templates', { query: { inbox_id: conv!.inbox_id } }),
  });
  const approved = (templates.data ?? []).filter((t) => t.status === 'APPROVED');
  const [chosen, setChosen] = useState<Template | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const params = useMemo(() => (chosen ? [...new Set([...chosen.body_content.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]))] : []), [chosen]);

  async function send() {
    if (!chosen) return;
    setSending(true);
    try {
      const p: Record<string, string> = {};
      for (const k of params) p[`body:${k}`] = values[k] ?? '';
      await api(`/api/v1/conversations/${uuid}/messages`, {
        method: 'POST',
        body: { sender_type: 'agent', private: false, message: '', attachments: [], whatsapp_template_id: chosen.id, whatsapp_template_params: p },
      });
      qc.invalidateQueries({ queryKey: ['messages', uuid] });
      router.back();
    } catch (e) {
      Alert.alert('Not sent', (e as Error).message);
    } finally {
      setSending(false);
    }
  }

  const input = { borderWidth: StyleSheet.hairlineWidth, borderColor: c.input, borderRadius: radius.sm, padding: 10, color: c.foreground, fontFamily: fonts.regular, fontSize: 15, backgroundColor: c.card } as const;

  return (
    <>
      <Stack.Screen options={{ title: chosen ? chosen.name : 'WhatsApp templates' }} />
      <KeyboardAwareScrollView bottomOffset={24} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
        {!chosen ? (
          templates.isLoading ? (
            <ActivityIndicator color={c.primary} style={{ marginTop: 24 }} />
          ) : approved.length ? (
            approved.map((t) => (
              <Pressable key={t.id} onPress={() => setChosen(t)} style={({ pressed }) => ({ padding: 14, borderRadius: radius.lg, backgroundColor: c.secondary, gap: 4, opacity: pressed ? 0.7 : 1 })}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Icon name="file-text" color={c.primary} size={16} />
                  <T weight="medium">{t.name}</T>
                  <T size={12} muted>
                    {t.language}
                  </T>
                </View>
                <T size={13} muted numberOfLines={3}>
                  {t.body_content}
                </T>
              </Pressable>
            ))
          ) : (
            <Empty icon="file-text" title="No approved templates" subtitle="Create and get templates approved in Libredesk's WhatsApp inbox settings." />
          )
        ) : (
          <>
            <View style={{ padding: 14, borderRadius: radius.lg, backgroundColor: c.secondary }}>
              <T>{chosen.body_content.replace(/\{\{(\w+)\}\}/g, (_m, k) => values[k] || `{{${k}}}`)}</T>
            </View>
            {params.map((k) => (
              <View key={k} style={{ gap: 4 }}>
                <T size={13} weight="medium" muted>
                  {`Variable {{${k}}}`}
                </T>
                <TextInput value={values[k] ?? ''} onChangeText={(v) => setValues((s) => ({ ...s, [k]: v }))} style={input} />
              </View>
            ))}
            <Button label="Send template" icon="send" onPress={send} loading={sending} disabled={params.some((k) => !values[k])} />
            <Button label="Choose another" variant="ghost" onPress={() => setChosen(null)} />
          </>
        )}
      </KeyboardAwareScrollView>
    </>
  );
}
