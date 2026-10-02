import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { ContactForm } from '@/components/contact-form';
import { Row } from '@/components/conversation-list';
import { Avatar, Button, Icon, T } from '@/components/ui';
import { api, type Page } from '@/lib/api';
import { can, useAuth } from '@/lib/auth';
import { updateContact, type ContactFields, type ContactRecord } from '@/lib/contacts';
import { fullName, relativeTime } from '@/lib/format';
import { fonts, radius, useColors } from '@/lib/theme';
import type { ConversationListItem } from '@/lib/types';

type Note = { id: number; created_at: string; note: string; first_name: string; last_name: string };

const fieldsOf = (ct: ContactRecord): ContactFields => ({
  first_name: ct.first_name ?? '',
  last_name: ct.last_name ?? '',
  email: ct.email ?? '',
  phone_number: ct.phone_number ?? '',
  phone_number_country_code: ct.phone_number_country_code ?? '',
});

export default function ContactPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const c = useColors();
  const router = useRouter();
  const qc = useQueryClient();
  const { user } = useAuth();
  const contact = useQuery({ queryKey: ['contact', id], queryFn: () => api<ContactRecord>(`/api/v1/contacts/${id}`) });
  const notes = useQuery({ queryKey: ['contact-notes', id], queryFn: () => api<Note[]>(`/api/v1/contacts/${id}/notes`).catch(() => []) });
  const email = contact.data?.email;
  const convs = useQuery({
    queryKey: ['contact-conversations', email],
    enabled: !!email && can(user, 'conversations:read_all'),
    queryFn: () =>
      api<Page<ConversationListItem>>('/api/v1/conversations/all', {
        query: { page: 1, page_size: 20, order_by: 'conversations.last_message_at', order: 'desc', filters: JSON.stringify([{ model: 'users', field: 'email', operator: 'equals', value: email }]) },
      }),
  });
  const [edit, setEdit] = useState<ContactFields | null>(null);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState('');

  const ct = contact.data;
  if (!ct) return <Stack.Screen options={{ title: '', headerLargeTitle: false }} />;

  async function save() {
    if (!edit) return;
    setSaving(true);
    try {
      await updateContact(ct!.id, edit);
      setEdit(null);
      qc.invalidateQueries({ queryKey: ['contact', id] });
      qc.invalidateQueries({ queryKey: ['contacts'] });
    } catch (e) {
      Alert.alert('Could not save', (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function addNote() {
    if (!note.trim()) return;
    try {
      await api(`/api/v1/contacts/${id}/notes`, { method: 'POST', body: { note: note.trim() } });
      setNote('');
      qc.invalidateQueries({ queryKey: ['contact-notes', id] });
    } catch (e) {
      Alert.alert('Could not add note', (e as Error).message);
    }
  }

  const card = { backgroundColor: c.card, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, overflow: 'hidden' } as const;
  const heading = (t: string) => (
    <T size={12} weight="medium" muted style={{ textTransform: 'uppercase', marginHorizontal: 4 }}>
      {t}
    </T>
  );

  return (
    <>
      <Stack.Screen options={{ title: fullName(ct), headerLargeTitle: false }} />
      {can(user, 'contacts:write') ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button onPress={() => (edit ? save() : setEdit(fieldsOf(ct)))} disabled={saving} variant={edit ? 'done' : 'plain'}>
            {edit ? 'Save' : 'Edit'}
          </Stack.Toolbar.Button>
        </Stack.Toolbar>
      ) : null}
      <KeyboardAwareScrollView bottomOffset={24} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, gap: 18 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Avatar person={ct} size={80} />
          <T weight="semibold" size={20}>
            {fullName(ct)}
          </T>
          <T size={13} muted>
            {[ct.email, ct.phone_number].filter(Boolean).join(' · ')}
          </T>
        </View>

        {edit ? (
          <>
            <ContactForm value={edit} onChange={setEdit} />
            <Button label="Cancel" variant="ghost" onPress={() => setEdit(null)} />
          </>
        ) : (
          <Button label="New conversation" icon="edit" onPress={() => router.push({ pathname: '/compose', params: { contact_id: String(ct.id) } })} />
        )}

        <View style={{ gap: 6 }}>
          {heading('Notes')}
          <View style={card}>
            {(notes.data ?? []).map((n, i) => (
              <View key={n.id} style={{ padding: 14, gap: 4, borderTopWidth: i ? StyleSheet.hairlineWidth : 0, borderColor: c.border }}>
                <T>{n.note}</T>
                <T size={12} muted>
                  {`${n.first_name} ${n.last_name ?? ''}`.trim()} · {relativeTime(n.created_at)}
                </T>
              </View>
            ))}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderTopWidth: notes.data?.length ? StyleSheet.hairlineWidth : 0, borderColor: c.border }}>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="Add a note about this contact"
                placeholderTextColor={c.foregroundLighter}
                multiline
                style={{ flex: 1, color: c.foreground, fontFamily: fonts.regular, fontSize: 15, paddingHorizontal: 4 }}
              />
              <Pressable onPress={addNote} disabled={!note.trim()} hitSlop={8}>
                <Icon name="plus-circle" size={22} color={note.trim() ? c.primary : undefined} />
              </Pressable>
            </View>
          </View>
        </View>

        {convs.data?.results.length ? (
          <View style={{ gap: 6 }}>
            {heading('Conversations')}
            <View style={card}>
              {convs.data.results.map((cv) => (
                <Row key={cv.uuid} item={cv} onPress={() => router.push({ pathname: '/conversation/[uuid]', params: { uuid: cv.uuid } })} />
              ))}
            </View>
          </View>
        ) : null}
      </KeyboardAwareScrollView>
    </>
  );
}
