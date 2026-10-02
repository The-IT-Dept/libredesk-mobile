import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { Avatar, Button, Icon, T } from '@/components/ui';
import { api } from '@/lib/api';
import { can, useAuth } from '@/lib/auth';
import { fullName, relativeTime } from '@/lib/format';
import { fonts, radius, useColors } from '@/lib/theme';
import type { Conversation } from '@/lib/types';

type Attr = { id: number; key: string; name: string; description: string; data_type: string; values: string[] | null; applies_to: string };

// Contact panel: who the customer is, the custom fields on the contact and on this conversation,
// and their other conversations.
export default function ContactPanel() {
  const { uuid } = useLocalSearchParams<{ uuid: string }>();
  const c = useColors();
  const router = useRouter();
  const qc = useQueryClient();
  const { user } = useAuth();
  const conv = useQuery({ queryKey: ['conversation', uuid], queryFn: () => api<Conversation>(`/api/v1/conversations/${uuid}`) });
  const attrs = useQuery({
    queryKey: ['custom-attributes'],
    queryFn: async () => [
      ...(await api<Attr[]>('/api/v1/custom-attributes', { query: { applies_to: 'contact' } })),
      ...(await api<Attr[]>('/api/v1/custom-attributes', { query: { applies_to: 'conversation' } })),
    ],
    staleTime: 300_000,
  });
  const d = conv.data;
  const [edit, setEdit] = useState<Record<string, string> | null>(null);
  const [saving, setSaving] = useState(false);

  if (!d) return <Stack.Screen options={{ title: 'Contact' }} />;
  const contact = d.contact;
  const canEdit = can(user, 'contacts:write');

  async function saveContact() {
    if (!edit) return;
    setSaving(true);
    try {
      const form = new FormData();
      form.append('first_name', edit.first_name ?? contact.first_name);
      form.append('last_name', edit.last_name ?? contact.last_name ?? '');
      form.append('email', edit.email ?? contact.email ?? '');
      form.append('phone_number', edit.phone_number ?? contact.phone_number ?? '');
      form.append('phone_number_country_code', contact.phone_number_country_code ?? '');
      await api(`/api/v1/contacts/${contact.id}`, { method: 'PUT', body: form });
      setEdit(null);
      qc.invalidateQueries({ queryKey: ['conversation', uuid] });
      qc.invalidateQueries({ queryKey: ['lists'] });
    } catch (e) {
      Alert.alert('Could not save', (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function saveAttr(a: Attr, value: unknown) {
    const onContact = a.applies_to === 'contact';
    const current = (onContact ? contact.custom_attributes : d!.custom_attributes) ?? {};
    try {
      await api(onContact ? `/api/v1/conversations/${uuid}/contacts/custom-attributes` : `/api/v1/conversations/${uuid}/custom-attributes`, {
        method: 'PUT',
        body: { ...current, [a.key]: value },
      });
      qc.invalidateQueries({ queryKey: ['conversation', uuid] });
    } catch (e) {
      Alert.alert('Could not save', (e as Error).message);
    }
  }

  const card = { backgroundColor: c.card, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, overflow: 'hidden' } as const;
  const row = { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 11, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border } as const;
  const input = { flex: 1, color: c.foreground, fontFamily: fonts.regular, fontSize: 15, padding: 0, textAlign: 'right' } as const;

  const field = (key: 'first_name' | 'last_name' | 'email' | 'phone_number', label: string, first = false) => (
    <View style={[row, first && { borderTopWidth: 0 }]}>
      <T muted style={{ width: 90 }}>
        {label}
      </T>
      {edit ? (
        <TextInput
          defaultValue={(contact[key] as string | null) ?? ''}
          onChangeText={(v) => setEdit((e) => ({ ...e, [key]: v }))}
          autoCapitalize={key === 'email' ? 'none' : 'words'}
          keyboardType={key === 'email' ? 'email-address' : key === 'phone_number' ? 'phone-pad' : 'default'}
          style={input}
        />
      ) : (
        <T style={{ flex: 1, textAlign: 'right' }} selectable numberOfLines={1}>
          {(contact[key] as string | null) || '—'}
        </T>
      )}
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ title: 'Contact' }} />
      <KeyboardAwareScrollView bottomOffset={24} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, gap: 18 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Avatar person={contact} size={72} />
          <T weight="semibold" size={20}>
            {fullName(contact)}
          </T>
        </View>

        <View style={{ gap: 6 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginHorizontal: 4 }}>
            <T size={12} weight="medium" muted style={{ textTransform: 'uppercase' }}>
              Details
            </T>
            {canEdit ? (
              <Pressable onPress={() => (edit ? saveContact() : setEdit({}))} disabled={saving}>
                <T size={13} weight="semibold" color={c.primary}>
                  {edit ? (saving ? 'Saving…' : 'Save') : 'Edit'}
                </T>
              </Pressable>
            ) : null}
          </View>
          <View style={card}>
            {field('first_name', 'First name', true)}
            {field('last_name', 'Last name')}
            {field('email', 'Email')}
            {field('phone_number', 'Phone')}
          </View>
        </View>

        {(['contact', 'conversation'] as const).map((scope) => {
          const list = (attrs.data ?? []).filter((a) => a.applies_to === scope);
          if (!list.length) return null;
          const values = (scope === 'contact' ? contact.custom_attributes : d.custom_attributes) ?? {};
          return (
            <View key={scope} style={{ gap: 6 }}>
              <T size={12} weight="medium" muted style={{ textTransform: 'uppercase', marginHorizontal: 4 }}>
                {scope === 'contact' ? 'Contact fields' : 'Conversation fields'}
              </T>
              <View style={card}>
                {list.map((a, i) => {
                  const v = values[a.key];
                  return (
                    <View key={a.key} style={[row, i === 0 && { borderTopWidth: 0 }, a.data_type === 'list' && { flexDirection: 'column', alignItems: 'stretch' }]}>
                      <T muted style={a.data_type === 'list' ? undefined : { width: 130 }}>
                        {a.name}
                      </T>
                      {a.data_type === 'checkbox' ? (
                        <View style={{ flex: 1, alignItems: 'flex-end' }}>
                          <Switch value={!!v} onValueChange={(nv) => saveAttr(a, nv)} trackColor={{ true: c.primary }} />
                        </View>
                      ) : a.data_type === 'list' ? (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                          {(a.values ?? []).map((opt) => (
                            <Pressable
                              key={opt}
                              onPress={() => saveAttr(a, v === opt ? '' : opt)}
                              style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.full, backgroundColor: v === opt ? c.primary : c.secondary }}>
                              <T size={13} weight="medium" color={v === opt ? c.primaryForeground : c.foreground}>
                                {opt}
                              </T>
                            </Pressable>
                          ))}
                        </View>
                      ) : (
                        <TextInput
                          defaultValue={v == null ? '' : String(v)}
                          placeholder="—"
                          placeholderTextColor={c.foregroundLighter}
                          keyboardType={a.data_type === 'number' ? 'numeric' : 'default'}
                          autoCapitalize="none"
                          onEndEditing={(e) => {
                            const nv = e.nativeEvent.text.trim();
                            if (nv !== (v == null ? '' : String(v))) saveAttr(a, a.data_type === 'number' && nv ? Number(nv) : nv);
                          }}
                          style={input}
                        />
                      )}
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })}

        {d.previous_conversations?.length ? (
          <View style={{ gap: 6 }}>
            <T size={12} weight="medium" muted style={{ textTransform: 'uppercase', marginHorizontal: 4 }}>
              Previous conversations
            </T>
            <View style={card}>
              {d.previous_conversations.map((p, i) => (
                <Pressable
                  key={p.uuid}
                  onPress={() => {
                    router.back();
                    router.push({ pathname: '/conversation/[uuid]', params: { uuid: p.uuid } });
                  }}
                  style={[row, i === 0 && { borderTopWidth: 0 }]}>
                  <View style={{ flex: 1 }}>
                    <T numberOfLines={1}>{p.subject || p.last_message || 'Conversation'}</T>
                    <T size={12} muted numberOfLines={1}>
                      {p.last_message}
                    </T>
                  </View>
                  <T size={12} muted>
                    {relativeTime(p.last_message_at)}
                  </T>
                  <Icon name="chevron-right" size={16} />
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
        {edit ? <Button label="Cancel editing" variant="ghost" onPress={() => setEdit(null)} /> : null}
      </KeyboardAwareScrollView>
    </>
  );
}
