import { useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActionSheetIOS, ActivityIndicator, Alert, Platform, Pressable, ScrollView, TextInput, View, type LayoutChangeEvent } from 'react-native';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '@/lib/api';
import { composerBus, type MacroPick } from '@/lib/composer-bus';
import { textToHtml, withinWhatsAppWindow } from '@/lib/format';
import { fonts, radius, useColors } from '@/lib/theme';
import type { Conversation, Message } from '@/lib/types';
import { Glass } from './glass';
import { Icon, Sheet, T } from './ui';

type LocalFile = { uri: string; name: string; type: string };

const emailRe = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
export const COMPOSER_INPUT_ID = 'conversation-composer';

// Who an email reply goes to: whoever sent the last incoming message (or the contact), minus our own addresses.
function replyTo(conv: Conversation, messages: Message[]) {
  const ours = [conv.inbox_mail, conv.inbox_reply_to].filter(Boolean).map((a) => a!.toLowerCase());
  const last = messages.find((m) => m.type !== 'activity' && !m.private);
  const src: unknown = last?.type === 'outgoing' ? last.meta?.to : last?.meta?.from;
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

// Floating composer: sticks to the keyboard (react-native-keyboard-controller) and is drawn in
// Liquid Glass on iOS 26, so the thread scrolls underneath it. Reports its height so the list
// can keep the last message clear of it.
export function Composer({ conv, messages, onHeight, onSent }: { conv: Conversation; messages: Message[]; onHeight: (h: number) => void; onSent?: () => void }) {
  const c = useColors();
  const qc = useQueryClient();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<'reply' | 'note'>('reply');
  const [text, setText] = useState('');
  const [files, setFiles] = useState<LocalFile[]>([]);
  const [sending, setSending] = useState(false);
  const [macro, setMacro] = useState<MacroPick | null>(null);
  const [attachSheet, setAttachSheet] = useState(false);

  const whatsapp = conv.inbox_channel === 'whatsapp';
  const needsTemplate = whatsapp && mode === 'reply' && !withinWhatsAppWindow(conv.contact_last_inbound_at);
  const canSend = !sending && (!!text.trim() || files.length > 0);

  // A macro picked in the macros sheet lands here.
  useEffect(
    () =>
      composerBus.listen(conv.uuid, (m) => {
        setText((t) => (t ? t + '\n\n' : '') + m.text);
        setMacro(m);
      }),
    [conv.uuid],
  );

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['messages', conv.uuid] });
    qc.invalidateQueries({ queryKey: ['conversation', conv.uuid] });
    qc.invalidateQueries({ queryKey: ['lists'] });
  };

  async function send() {
    if (!canSend) return;
    setSending(true);
    try {
      const ids = await Promise.all(files.map(upload));
      const to = conv.inbox_channel === 'email' && mode === 'reply' ? replyTo(conv, messages) : [];
      if (conv.inbox_channel === 'email' && mode === 'reply' && !to.length) throw new Error('No recipient email address for this conversation.');
      const base = { sender_type: 'agent', private: mode === 'note', to };
      const html = text.trim() ? textToHtml(text.trim()) : '';
      if (whatsapp && mode === 'reply' && ids.length > 1) {
        // WhatsApp takes one attachment per message: caption on the first.
        for (const [i, id] of ids.entries()) {
          await api(`/api/v1/conversations/${conv.uuid}/messages`, { method: 'POST', body: { ...base, message: i === 0 ? html : '', attachments: [id] } });
        }
      } else {
        await api(`/api/v1/conversations/${conv.uuid}/messages`, { method: 'POST', body: { ...base, message: html, attachments: ids } });
      }
      if (macro?.actions.length) {
        await api(`/api/v1/conversations/${conv.uuid}/macros/${macro.id}/apply`, { method: 'POST', body: macro.actions, raw: true });
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onSent?.();
      setText('');
      setFiles([]);
      setMacro(null);
      refresh();
    } catch (e) {
      Alert.alert('Not sent', (e as Error).message);
    } finally {
      setSending(false);
    }
  }

  async function pick(kind: 'photo' | 'camera' | 'file') {
    if (kind === 'photo') {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 0.8, allowsMultipleSelection: true });
      if (!r.canceled) setFiles((f) => [...f, ...r.assets.map((a) => ({ uri: a.uri, name: a.fileName ?? `photo-${Date.now()}.jpg`, type: a.mimeType ?? 'image/jpeg' }))]);
    } else if (kind === 'camera') {
      if (!(await ImagePicker.requestCameraPermissionsAsync()).granted) return;
      const r = await ImagePicker.launchCameraAsync({ quality: 0.8 });
      if (!r.canceled) setFiles((f) => [...f, ...r.assets.map((a) => ({ uri: a.uri, name: a.fileName ?? `photo-${Date.now()}.jpg`, type: a.mimeType ?? 'image/jpeg' }))]);
    } else {
      const r = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
      if (!r.canceled) setFiles((f) => [...f, ...r.assets.map((a) => ({ uri: a.uri, name: a.name, type: a.mimeType ?? 'application/octet-stream' }))]);
    }
  }

  const MORE = [
    { key: 'macro', label: 'Insert macro', icon: 'zap' as const },
    { key: 'photo', label: 'Photo or video', icon: 'image' as const },
    { key: 'camera', label: 'Take photo', icon: 'camera' as const },
    { key: 'file', label: 'File', icon: 'file' as const },
    { key: 'mode', label: mode === 'reply' ? 'Write a private note' : 'Write a reply', icon: (mode === 'reply' ? 'lock' : 'message-circle') as 'lock' },
  ];

  function onMore(key: string) {
    setAttachSheet(false);
    if (key === 'macro') router.push({ pathname: '/conversation/[uuid]/macros', params: { uuid: conv.uuid, view: mode === 'note' ? 'adding_private_note' : 'replying' } });
    else if (key === 'mode') setMode((m) => (m === 'reply' ? 'note' : 'reply'));
    else pick(key as 'photo' | 'camera' | 'file');
  }

  function openMore() {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions({ options: [...MORE.map((m) => m.label), 'Cancel'], cancelButtonIndex: MORE.length }, (i) => i < MORE.length && onMore(MORE[i].key));
    } else {
      setAttachSheet(true);
    }
  }

  return (
    <KeyboardStickyView offset={{ closed: 0, opened: insets.bottom - 6 }} style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
      <View onLayout={(e: LayoutChangeEvent) => onHeight(e.nativeEvent.layout.height)} style={{ paddingHorizontal: 10, paddingTop: 6, paddingBottom: insets.bottom + 6, gap: 8 }}>
        {needsTemplate ? (
          <Glass style={{ borderRadius: radius.lg + 6, padding: 14, gap: 10 }} fallback={c.card}>
            <T size={13} color={c.warningText}>
              The 24-hour WhatsApp window has closed. Start again with an approved template.
            </T>
            <Pressable onPress={() => router.push({ pathname: '/conversation/[uuid]/templates', params: { uuid: conv.uuid } })} style={{ alignSelf: 'flex-start' }}>
              <Glass interactive tint={c.primary} style={{ borderRadius: radius.full, paddingHorizontal: 16, paddingVertical: 9 }}>
                <T weight="semibold" size={14} color={c.primaryForeground}>
                  Send a template
                </T>
              </Glass>
            </Pressable>
            <Pressable onPress={() => setMode('note')}>
              <T size={13} color={c.primary}>
                Or add a private note
              </T>
            </Pressable>
          </Glass>
        ) : null}

        {files.length || macro || mode === 'note' ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 4 }} keyboardShouldPersistTaps="handled">
            {mode === 'note' ? (
              <Pressable onPress={() => setMode('reply')}>
                <Glass tint={c.private} style={{ borderRadius: radius.full, paddingHorizontal: 10, paddingVertical: 5, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Icon name="lock" size={12} color={c.warningText} />
                  <T size={12} weight="medium" color={c.warningText}>
                    Private note
                  </T>
                  <Icon name="x" size={12} color={c.warningText} />
                </Glass>
              </Pressable>
            ) : null}
            {macro?.actions.length ? (
              <Pressable onPress={() => setMacro(null)}>
                <Glass style={{ borderRadius: radius.full, paddingHorizontal: 10, paddingVertical: 5, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Icon name="zap" size={12} color={c.primary} />
                  <T size={12}>Macro actions run on send</T>
                  <Icon name="x" size={12} />
                </Glass>
              </Pressable>
            ) : null}
            {files.map((f, i) => (
              <Pressable key={f.uri + i} onPress={() => setFiles((all) => all.filter((_, j) => j !== i))}>
                <Glass style={{ borderRadius: radius.full, paddingHorizontal: 10, paddingVertical: 5, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Icon name="paperclip" size={12} />
                  <T size={12} numberOfLines={1} style={{ maxWidth: 150 }}>
                    {f.name}
                  </T>
                  <Icon name="x" size={12} />
                </Glass>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        {!needsTemplate ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
            <Pressable onPress={openMore} hitSlop={6}>
              <Glass interactive style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="plus" size={22} color={c.foreground} />
              </Glass>
            </Pressable>
            <Glass
              tint={mode === 'note' ? c.private : undefined}
              fallback={mode === 'note' ? c.private : c.card}
              style={{ flex: 1, minHeight: 44, borderRadius: 22, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 4 }}>
              <TextInput
                nativeID={COMPOSER_INPUT_ID}
                value={text}
                onChangeText={setText}
                placeholder={mode === 'note' ? 'Private note…' : whatsapp ? 'WhatsApp message' : 'Reply…'}
                placeholderTextColor={c.foregroundLighter}
                multiline
                style={{ maxHeight: 150, paddingTop: 8, paddingBottom: 8, color: c.foreground, fontFamily: fonts.regular, fontSize: 16 }}
              />
            </Glass>
            <Pressable onPress={send} disabled={!canSend} hitSlop={6}>
              <Glass interactive tint={canSend ? c.primary : undefined} fallback={canSend ? c.primary : c.muted} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }}>
                {sending ? <ActivityIndicator color={c.primaryForeground} /> : <Icon name="arrow-up" size={22} color={canSend ? c.primaryForeground : c.mutedForeground} />}
              </Glass>
            </Pressable>
          </View>
        ) : null}
      </View>

      <Sheet visible={attachSheet} title="Add" onClose={() => setAttachSheet(false)} onSelect={onMore} options={MORE} />
    </KeyboardStickyView>
  );
}
