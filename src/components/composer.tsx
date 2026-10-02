import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '@/lib/api';
import { htmlToText, textToHtml, withinWhatsAppWindow } from '@/lib/format';
import { fonts, radius, useColors } from '@/lib/theme';
import type { Conversation, Message } from '@/lib/types';
import { Button, Icon, Sheet, T } from './ui';

type LocalFile = { uri: string; name: string; type: string };
type Action = { type: string; value: string[] };
type Template = { id: number; name: string; language: string; status: string; body_content: string; header_type: string };

const emailRe = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

// Who an email reply goes to: whoever sent the last incoming message (or the contact), minus our own addresses.
function replyTo(conv: Conversation, messages: Message[]) {
  const ours = [conv.inbox_mail, conv.inbox_reply_to].filter(Boolean).map((a) => a!.toLowerCase());
  const last = messages.find((m) => m.type !== 'activity' && !m.private);
  let src: unknown = last?.type === 'outgoing' ? last.meta?.to : last?.meta?.from;
  const found = (JSON.stringify(src ?? '').match(emailRe) ?? []).map((e) => e.toLowerCase());
  const list = found.filter((e) => !ours.includes(e) && !e.includes('+conv-'));
  if (!list.length && conv.contact.email) list.push(conv.contact.email);
  return [...new Set(list)];
}

async function upload(f: LocalFile) {
  const form = new FormData();
  form.append('files', { uri: f.uri, name: f.name, type: f.type } as any);
  form.append('linked_model', 'messages');
  const media = await api<{ id: number }>('/api/v1/media', { method: 'POST', body: form });
  return media.id;
}

export function Composer({ conv, messages }: { conv: Conversation; messages: Message[] }) {
  const c = useColors();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<'reply' | 'note'>('reply');
  const [text, setText] = useState('');
  const [files, setFiles] = useState<LocalFile[]>([]);
  const [sending, setSending] = useState(false);
  const [macroActions, setMacroActions] = useState<{ id: number; actions: Action[] } | null>(null);
  const [sheet, setSheet] = useState<null | 'attach' | 'macro' | 'template'>(null);
  const [template, setTemplate] = useState<Template | null>(null);

  const whatsapp = conv.inbox_channel === 'whatsapp';
  const windowOpen = !whatsapp || withinWhatsAppWindow(conv.contact_last_inbound_at);
  const needsTemplate = whatsapp && mode === 'reply' && !windowOpen;

  const macros = useQuery({
    queryKey: ['macros', mode],
    enabled: sheet === 'macro',
    queryFn: () => api<{ id: number; name: string; has_message_content: boolean }[]>('/api/v1/macros/search', { query: { q: '', view: mode === 'note' ? 'adding_private_note' : 'replying' } }),
  });
  const templates = useQuery({
    queryKey: ['templates', conv.inbox_id],
    enabled: whatsapp,
    queryFn: () => api<Template[]>('/api/v1/whatsapp/templates', { query: { inbox_id: conv.inbox_id } }),
  });
  const approved = useMemo(() => (templates.data ?? []).filter((t) => t.status === 'APPROVED'), [templates.data]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['messages', conv.uuid] });
    qc.invalidateQueries({ queryKey: ['conversation', conv.uuid] });
    qc.invalidateQueries({ queryKey: ['lists'] });
  };

  async function applyMacro(id: number, actions: Action[]) {
    if (actions.length) await api(`/api/v1/conversations/${conv.uuid}/macros/${id}/apply`, { method: 'POST', body: actions, raw: true });
  }

  async function send() {
    if (sending || (!text.trim() && !files.length)) return;
    setSending(true);
    try {
      const ids = await Promise.all(files.map(upload));
      const base = { sender_type: 'agent', private: mode === 'note', to: conv.inbox_channel === 'email' && mode === 'reply' ? replyTo(conv, messages) : [] };
      if (base.to.length === 0 && conv.inbox_channel === 'email' && mode === 'reply') throw new Error('No recipient email address for this conversation.');
      const html = text.trim() ? textToHtml(text.trim()) : '';
      if (whatsapp && mode === 'reply' && ids.length > 1) {
        // WhatsApp takes one attachment per message: caption on the first.
        for (const [i, id] of ids.entries()) {
          await api(`/api/v1/conversations/${conv.uuid}/messages`, { method: 'POST', body: { ...base, message: i === 0 ? html : '', attachments: [id] } });
        }
      } else {
        await api(`/api/v1/conversations/${conv.uuid}/messages`, { method: 'POST', body: { ...base, message: html, attachments: ids } });
      }
      if (macroActions) await applyMacro(macroActions.id, macroActions.actions);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setText('');
      setFiles([]);
      setMacroActions(null);
      refresh();
    } catch (e) {
      Alert.alert('Not sent', (e as Error).message);
    } finally {
      setSending(false);
    }
  }

  async function pickMacro(key: string) {
    setSheet(null);
    try {
      const macro = await api<{ id: number; message_content: string; actions: Action[] }>(`/api/v1/macros/${key}`);
      const actions = (macro.actions ?? []).map((a) => ({ type: a.type, value: a.value }));
      if (macro.message_content) {
        setText((t) => (t ? t + '\n\n' : '') + htmlToText(macro.message_content));
        setMacroActions({ id: macro.id, actions });
      } else {
        await applyMacro(macro.id, actions);
        refresh();
      }
    } catch (e) {
      Alert.alert('Macro failed', (e as Error).message);
    }
  }

  async function pickAttachment(key: string) {
    setSheet(null);
    if (key === 'photo') {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 0.8, allowsMultipleSelection: true });
      if (!r.canceled) setFiles((f) => [...f, ...r.assets.map((a) => ({ uri: a.uri, name: a.fileName ?? `photo-${Date.now()}.jpg`, type: a.mimeType ?? 'image/jpeg' }))]);
    } else if (key === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return;
      const r = await ImagePicker.launchCameraAsync({ quality: 0.8 });
      if (!r.canceled) setFiles((f) => [...f, ...r.assets.map((a) => ({ uri: a.uri, name: a.fileName ?? `photo-${Date.now()}.jpg`, type: a.mimeType ?? 'image/jpeg' }))]);
    } else {
      const r = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
      if (!r.canceled) setFiles((f) => [...f, ...r.assets.map((a) => ({ uri: a.uri, name: a.name, type: a.mimeType ?? 'application/octet-stream' }))]);
    }
  }

  return (
    <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border, backgroundColor: c.background, paddingBottom: Math.max(insets.bottom, 8) }}>
      <View style={{ flexDirection: 'row', gap: 4, paddingHorizontal: 12, paddingTop: 8 }}>
        {(['reply', 'note'] as const).map((m) => (
          <Pressable
            key={m}
            onPress={() => setMode(m)}
            style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.sm, backgroundColor: mode === m ? (m === 'note' ? c.private : c.secondary) : 'transparent' }}>
            <T size={13} weight="medium" muted={mode !== m}>
              {m === 'reply' ? 'Reply' : 'Private note'}
            </T>
          </Pressable>
        ))}
      </View>

      {needsTemplate ? (
        <View style={{ margin: 12, padding: 12, borderRadius: radius.md, backgroundColor: c.warning + '1A', gap: 8 }}>
          <T size={13} color={c.warningText}>
            The 24-hour WhatsApp window has closed. You can only start the conversation again with an approved template.
          </T>
          <Button label={approved.length ? 'Send a template' : 'No approved templates'} disabled={!approved.length} variant="secondary" icon="file-text" onPress={() => setSheet('template')} />
        </View>
      ) : (
        <>
          {files.length ? (
            <ScrollView horizontal style={{ paddingHorizontal: 12, paddingTop: 8 }} contentContainerStyle={{ gap: 6 }}>
              {files.map((f, i) => (
                <Pressable key={f.uri + i} onPress={() => setFiles((all) => all.filter((_, j) => j !== i))} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.sm, backgroundColor: c.secondary }}>
                  <Icon name="paperclip" size={12} />
                  <T size={12} numberOfLines={1} style={{ maxWidth: 140 }}>
                    {f.name}
                  </T>
                  <Icon name="x" size={12} />
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
          {macroActions?.actions.length ? (
            <T size={11} muted style={{ paddingHorizontal: 16, paddingTop: 6 }}>
              Macro actions run after sending.
            </T>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, paddingHorizontal: 8, paddingTop: 6 }}>
            <Pressable onPress={() => setSheet('attach')} hitSlop={6} style={{ padding: 8 }}>
              <Icon name="paperclip" size={20} />
            </Pressable>
            <Pressable onPress={() => setSheet('macro')} hitSlop={6} style={{ padding: 8 }}>
              <Icon name="zap" size={20} />
            </Pressable>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder={mode === 'note' ? 'Add a private note…' : 'Write a reply…'}
              placeholderTextColor={c.foregroundLighter}
              multiline
              style={{
                flex: 1,
                maxHeight: 140,
                minHeight: 38,
                paddingHorizontal: 12,
                paddingTop: 9,
                paddingBottom: 9,
                borderRadius: radius.lg,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: c.input,
                backgroundColor: mode === 'note' ? c.private : c.card,
                color: c.foreground,
                fontFamily: fonts.regular,
                fontSize: 15,
              }}
            />
            <Pressable
              onPress={send}
              disabled={sending || (!text.trim() && !files.length)}
              style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', opacity: sending || (!text.trim() && !files.length) ? 0.4 : 1 }}>
              <Icon name={sending ? 'loader' : 'arrow-up'} size={20} color={c.primaryForeground} />
            </Pressable>
          </View>
        </>
      )}

      <Sheet
        visible={sheet === 'attach'}
        title="Attach"
        onClose={() => setSheet(null)}
        onSelect={pickAttachment}
        options={[
          { key: 'photo', label: 'Photo or video', icon: 'image' },
          { key: 'camera', label: 'Take photo', icon: 'camera' },
          { key: 'file', label: 'File', icon: 'file' },
        ]}
      />
      <Sheet
        visible={sheet === 'macro'}
        title="Macros"
        onClose={() => setSheet(null)}
        onSelect={pickMacro}
        options={(macros.data ?? []).map((m) => ({ key: String(m.id), label: m.name, icon: 'zap' as const }))}
        header={macros.isLoading ? <T muted style={{ paddingHorizontal: 20 }}>Loading…</T> : !macros.data?.length ? <T muted style={{ paddingHorizontal: 20 }}>No macros.</T> : null}
      />
      <Sheet
        visible={sheet === 'template'}
        title="WhatsApp templates"
        onClose={() => setSheet(null)}
        onSelect={(key) => {
          setSheet(null);
          setTemplate(approved.find((t) => String(t.id) === key) ?? null);
        }}
        options={approved.map((t) => ({ key: String(t.id), label: t.name, hint: t.body_content, icon: 'file-text' as const }))}
      />
      {template ? <TemplateForm conv={conv} template={template} onClose={() => setTemplate(null)} onSent={refresh} /> : null}
    </View>
  );
}

function TemplateForm({ conv, template, onClose, onSent }: { conv: Conversation; template: Template; onClose: () => void; onSent: () => void }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const params = useMemo(() => [...new Set([...(template.body_content.matchAll(/\{\{(\w+)\}\}/g))].map((m) => m[1]))], [template]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const preview = template.body_content.replace(/\{\{(\w+)\}\}/g, (_m, k) => values[k] || `{{${k}}}`);

  async function send() {
    setSending(true);
    try {
      const p: Record<string, string> = {};
      for (const k of params) p[`body:${k}`] = values[k] ?? '';
      await api(`/api/v1/conversations/${conv.uuid}/messages`, {
        method: 'POST',
        body: { sender_type: 'agent', private: false, message: '', attachments: [], whatsapp_template_id: template.id, whatsapp_template_params: p },
      });
      onSent();
      onClose();
    } catch (e) {
      Alert.alert('Not sent', (e as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <ScrollView style={{ backgroundColor: c.background }} contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: insets.bottom + 20 }} keyboardShouldPersistTaps="handled">
        <T weight="semibold" size={18}>
          {template.name}
        </T>
        <View style={{ padding: 12, borderRadius: radius.lg, backgroundColor: c.secondary }}>
          <T>{preview}</T>
        </View>
        {params.map((k) => (
          <View key={k} style={{ gap: 4 }}>
            <T size={13} weight="medium" muted>
              Variable {`{{${k}}}`}
            </T>
            <TextInput
              value={values[k] ?? ''}
              onChangeText={(v) => setValues((s) => ({ ...s, [k]: v }))}
              style={{ borderWidth: StyleSheet.hairlineWidth, borderColor: c.input, borderRadius: radius.sm, padding: 10, color: c.foreground, fontFamily: fonts.regular, fontSize: 15, backgroundColor: c.card }}
            />
          </View>
        ))}
        <Button label="Send template" onPress={send} loading={sending} disabled={params.some((k) => !values[k])} />
        <Button label="Cancel" variant="ghost" onPress={onClose} />
      </ScrollView>
    </Modal>
  );
}
