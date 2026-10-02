import { useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActionSheetIOS, ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type LayoutChangeEvent } from 'react-native';
import { KeyboardStickyView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { composerBus, type MacroPick } from '@/lib/composer-bus';
import { fullName, htmlToText, textToHtml, withinWhatsAppWindow } from '@/lib/format';
import { useAgents, useTeams } from '@/lib/queries';
import { realtime, type AgentTyping } from '@/lib/realtime';
import { fonts, radius, useColors } from '@/lib/theme';
import type { Conversation, Message } from '@/lib/types';
import { Glass } from './glass';
import { Icon, Sheet, T } from './ui';

type LocalFile = { uri: string; name: string; type: string };
type Recipients = { to: string[]; cc: string[]; bcc: string[] };
type Mention = { type: 'agent' | 'team'; id: number; label: string };
export type Draft = { conversation_uuid: string; type: 'reply' | 'private_note'; content: string; meta?: { macro_id?: number; macro_actions?: MacroPick['actions'] } };

const emailRe = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
export const COMPOSER_INPUT_ID = 'conversation-composer';

const emails = (v: unknown) => (JSON.stringify(v ?? '').match(emailRe) ?? []).map((e) => e.toLowerCase());
const unique = (a: string[]) => [...new Set(a)];

// Email recipients the way the web app prefills them: reply to the last sender, keep everyone else
// on the thread in CC, and never address our own inbox.
function defaultRecipients(conv: Conversation, messages: Message[]): Recipients {
  const ours = new Set([conv.inbox_mail, conv.inbox_reply_to].filter(Boolean).map((a) => a!.toLowerCase()));
  const keep = (list: string[]) => unique(list.filter((e) => !ours.has(e) && !e.includes('+conv-')));
  const contact = conv.contact.email?.toLowerCase();
  const last = messages.find((m) => (m.type === 'incoming' || m.type === 'outgoing') && !m.private);
  let to: string[] = [];
  let cc: string[] = [];
  if (last?.type === 'incoming') {
    to = keep(emails(last.meta?.from));
    cc = keep([...emails(last.meta?.cc), ...emails(last.meta?.to)]);
  } else if (last) {
    to = keep(emails(last.meta?.to));
    cc = keep(emails(last.meta?.cc));
  }
  if (!to.length && contact) to = [contact];
  cc = cc.filter((e) => !to.includes(e));
  return { to, cc, bcc: [] };
}

async function upload(f: LocalFile) {
  const form = new FormData();
  form.append('files', { uri: f.uri, name: f.name, type: f.type } as any);
  form.append('linked_model', 'messages');
  const media = await api<{ id: number }>('/api/v1/media', { method: 'POST', body: form });
  return media.id;
}

// Note HTML with @mentions rendered like the web editor (Tiptap mention spans).
function noteHtml(text: string, mentions: Mention[]) {
  let html = textToHtml(text);
  for (const m of mentions) {
    const label = m.label.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    html = html.split(`@${label}`).join(`<span class="mention" data-type="${m.type}" data-id="${m.id}" data-label="${label}">@${label}</span>`);
  }
  return html;
}

// Floating composer: sticks to the keyboard (react-native-keyboard-controller) and is drawn in
// Liquid Glass on iOS 26, so the thread scrolls underneath it. Reports its height so the list
// can keep the last message clear of it. Drafts sync with the web app; typing is broadcast so
// other agents see when someone is already replying.
export function Composer({
  conv,
  messages,
  draft,
  onHeight,
  onSent,
}: {
  conv: Conversation;
  messages: Message[];
  draft?: Draft;
  onHeight: (h: number) => void;
  onSent?: () => void;
}) {
  const c = useColors();
  const qc = useQueryClient();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { data: agents } = useAgents();
  const { data: teams } = useTeams();
  const [mode, setMode] = useState<'reply' | 'note'>(draft?.type === 'private_note' ? 'note' : 'reply');
  const [text, setText] = useState(draft ? htmlToText(draft.content) : '');
  const [files, setFiles] = useState<LocalFile[]>([]);
  const [sending, setSending] = useState(false);
  const [macro, setMacro] = useState<MacroPick | null>(draft?.meta?.macro_id ? { id: draft.meta.macro_id, text: '', actions: draft.meta.macro_actions ?? [] } : null);
  const [attachSheet, setAttachSheet] = useState(false);
  const [recipients, setRecipients] = useState<Recipients | null>(null);
  const [editingRecipients, setEditingRecipients] = useState(false);
  const [mentions, setMentions] = useState<Mention[]>([]);
  const [typers, setTypers] = useState<Record<number, AgentTyping>>({});
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTyping = useRef(false);

  const whatsapp = conv.inbox_channel === 'whatsapp';
  const email = conv.inbox_channel === 'email';
  const needsTemplate = whatsapp && mode === 'reply' && !withinWhatsAppWindow(conv.contact_last_inbound_at);
  const canSend = !sending && (!!text.trim() || files.length > 0);
  const rcpt = recipients ?? defaultRecipients(conv, messages);
  const draftType = mode === 'note' ? 'private_note' : 'reply';

  // A macro picked in the macros sheet lands here.
  useEffect(
    () =>
      composerBus.listen(conv.uuid, (m) => {
        setText((t) => (t ? t + '\n\n' : '') + m.text);
        setMacro(m);
      }),
    [conv.uuid],
  );

  // Other agents typing here ("agent_typing" from our fork); entries expire after 8 seconds.
  useEffect(() => {
    const timers = new Map<number, ReturnType<typeof setTimeout>>();
    const off = realtime.onAgentTyping(conv.uuid, (t) => {
      clearTimeout(timers.get(t.userId));
      setTypers((all) => {
        const next = { ...all };
        if (t.isTyping) next[t.userId] = t;
        else delete next[t.userId];
        return next;
      });
      if (t.isTyping)
        timers.set(
          t.userId,
          setTimeout(() => setTypers(({ [t.userId]: _gone, ...rest }) => rest), 8000),
        );
    });
    return () => {
      off();
      timers.forEach(clearTimeout);
      if (isTyping.current) realtime.sendTyping(conv.uuid, false, false);
    };
  }, [conv.uuid]);

  const typingNames = Object.values(typers)
    .filter((t) => t.userId !== user?.id)
    .map((t) => {
      const a = agents?.find((x) => x.id === t.userId);
      return { name: a ? a.first_name || fullName(a) : 'Someone', isPrivate: t.isPrivate };
    });

  // @mention suggestions while writing a private note.
  const mentionQuery = mode === 'note' ? text.match(/(?:^|\s)@([\w.-]*)$/)?.[1] : undefined;
  const suggestions = useMemo(() => {
    if (mentionQuery === undefined) return [];
    const q = mentionQuery.toLowerCase();
    const people: Mention[] = (agents ?? []).filter((a) => a.enabled && a.type !== 'contact').map((a) => ({ type: 'agent', id: a.id, label: fullName(a) }));
    const groups: Mention[] = (teams ?? []).map((t) => ({ type: 'team', id: t.id, label: t.name }));
    return [...people, ...groups].filter((m) => m.label.toLowerCase().includes(q)).slice(0, 6);
  }, [mentionQuery, agents, teams]);

  function pickMention(m: Mention) {
    setText((t) => t.replace(/@([\w.-]*)$/, `@${m.label} `));
    setMentions((all) => (all.some((x) => x.type === m.type && x.id === m.id) ? all : [...all, m]));
  }

  function saveDraft(value: string, type: 'reply' | 'private_note', macroPick: MacroPick | null) {
    if (draftTimer.current) clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(() => {
      const req = value.trim()
        ? api(`/api/v1/conversations/${conv.uuid}/draft`, {
            method: 'POST',
            body: { type, content: textToHtml(value.trim()), meta: macroPick ? { macro_id: macroPick.id, macro_actions: macroPick.actions } : {} },
          })
        : api(`/api/v1/conversations/${conv.uuid}/draft`, { method: 'DELETE', query: { type } });
      req.then(() => qc.invalidateQueries({ queryKey: ['drafts'] })).catch(() => {});
    }, 800);
  }

  function onChangeText(v: string) {
    setText(v);
    saveDraft(v, draftType, macro);
    // Tell other agents we're replying; stop after 4 seconds without typing.
    if (!isTyping.current) {
      isTyping.current = true;
      realtime.sendTyping(conv.uuid, true, mode === 'note');
    }
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => {
      isTyping.current = false;
      realtime.sendTyping(conv.uuid, false, mode === 'note');
    }, 4000);
  }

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
      if (email && mode === 'reply' && !rcpt.to.length) throw new Error('Add at least one recipient.');
      const live = mentions.filter((m) => text.includes(`@${m.label}`));
      const body =
        mode === 'note'
          ? { sender_type: 'agent', private: true, message: noteHtml(text.trim(), live), mentions: live.map(({ type, id }) => ({ type, id })) }
          : { sender_type: 'agent', private: false, message: text.trim() ? textToHtml(text.trim()) : '', ...(email ? rcpt : {}) };
      if (whatsapp && mode === 'reply' && ids.length > 1) {
        // WhatsApp takes one attachment per message: caption on the first.
        for (const [i, id] of ids.entries()) {
          await api(`/api/v1/conversations/${conv.uuid}/messages`, { method: 'POST', body: { ...body, message: i === 0 ? body.message : '', attachments: [id] } });
        }
      } else {
        await api(`/api/v1/conversations/${conv.uuid}/messages`, { method: 'POST', body: { ...body, attachments: ids } });
      }
      if (macro?.actions.length) {
        await api(`/api/v1/conversations/${conv.uuid}/macros/${macro.id}/apply`, { method: 'POST', body: macro.actions, raw: true });
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onSent?.();
      if (draftTimer.current) clearTimeout(draftTimer.current);
      api(`/api/v1/conversations/${conv.uuid}/draft`, { method: 'DELETE', query: { type: draftType } })
        .then(() => qc.invalidateQueries({ queryKey: ['drafts'] }))
        .catch(() => {});
      if (isTyping.current) {
        isTyping.current = false;
        realtime.sendTyping(conv.uuid, false, mode === 'note');
      }
      setText('');
      setFiles([]);
      setMacro(null);
      setMentions([]);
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

  function switchMode() {
    const next = mode === 'reply' ? 'note' : 'reply';
    setMode(next);
    if (text.trim()) saveDraft(text, next === 'note' ? 'private_note' : 'reply', macro);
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
    else if (key === 'mode') switchMode();
    else pick(key as 'photo' | 'camera' | 'file');
  }

  function openMore() {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions({ options: [...MORE.map((m) => m.label), 'Cancel'], cancelButtonIndex: MORE.length }, (i) => i < MORE.length && onMore(MORE[i].key));
    } else {
      setAttachSheet(true);
    }
  }

  const chip = { borderRadius: radius.full, paddingHorizontal: 10, paddingVertical: 5, flexDirection: 'row', alignItems: 'center', gap: 5 } as const;
  const fieldStyle = { flex: 1, color: c.foreground, fontFamily: fonts.regular, fontSize: 14, paddingVertical: 6 } as const;

  return (
    <KeyboardStickyView offset={{ closed: 0, opened: insets.bottom - 6 }} style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
      <View onLayout={(e: LayoutChangeEvent) => onHeight(e.nativeEvent.layout.height)} style={{ paddingHorizontal: 10, paddingTop: 6, paddingBottom: insets.bottom + 6, gap: 8 }}>
        {typingNames.length ? (
          <Glass style={[chip, { alignSelf: 'flex-start' }]}>
            <Icon name="edit-3" size={12} color={c.warningText} />
            <T size={12} weight="medium" color={c.warningText}>
              {typingNames.map((t) => t.name).join(', ')} {typingNames.length > 1 ? 'are' : 'is'} {typingNames.every((t) => t.isPrivate) ? 'writing a note' : 'replying'}…
            </T>
          </Glass>
        ) : null}

        {suggestions.length ? (
          <Glass style={{ borderRadius: radius.lg + 4, paddingVertical: 4, overflow: 'hidden' }}>
            {suggestions.map((m) => (
              <Pressable key={`${m.type}${m.id}`} onPress={() => pickMention(m)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 9, opacity: pressed ? 0.6 : 1 })}>
                <Icon name={m.type === 'team' ? 'users' : 'user'} size={15} color={c.primary} />
                <T>{m.label}</T>
                <T size={12} muted>
                  {m.type === 'team' ? 'team' : ''}
                </T>
              </Pressable>
            ))}
          </Glass>
        ) : null}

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

        {email && mode === 'reply' ? (
          editingRecipients ? (
            <Glass style={{ borderRadius: radius.lg + 4, paddingHorizontal: 14, paddingVertical: 8, gap: 2 }}>
              {(['to', 'cc', 'bcc'] as const).map((k) => (
                <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderBottomWidth: k === 'bcc' ? 0 : StyleSheet.hairlineWidth, borderColor: c.border }}>
                  <T size={13} muted style={{ width: 30 }}>
                    {k === 'to' ? 'To' : k === 'cc' ? 'Cc' : 'Bcc'}
                  </T>
                  <TextInput
                    defaultValue={rcpt[k].join(', ')}
                    onEndEditing={(e) => setRecipients({ ...rcpt, [k]: unique(emails(e.nativeEvent.text)) })}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    placeholder={k === 'to' ? 'Recipients' : 'Optional'}
                    placeholderTextColor={c.foregroundLighter}
                    style={fieldStyle}
                  />
                </View>
              ))}
              <Pressable onPress={() => setEditingRecipients(false)} style={{ alignSelf: 'flex-end', paddingVertical: 4 }}>
                <T size={13} weight="semibold" color={c.primary}>
                  Done
                </T>
              </Pressable>
            </Glass>
          ) : (
            <Pressable onPress={() => setEditingRecipients(true)} style={{ alignSelf: 'flex-start', maxWidth: '100%' }}>
              <Glass style={chip}>
                <Icon name="mail" size={12} />
                <T size={12} numberOfLines={1} style={{ flexShrink: 1 }}>
                  To {rcpt.to.join(', ') || 'nobody'}
                  {rcpt.cc.length ? ` · Cc ${rcpt.cc.length}` : ''}
                  {rcpt.bcc.length ? ` · Bcc ${rcpt.bcc.length}` : ''}
                </T>
                <Icon name="chevron-down" size={12} />
              </Glass>
            </Pressable>
          )
        ) : null}

        {files.length || macro || mode === 'note' ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingHorizontal: 4 }} keyboardShouldPersistTaps="handled">
            {mode === 'note' ? (
              <Pressable onPress={switchMode}>
                <Glass tint={c.private} style={chip}>
                  <Icon name="lock" size={12} color={c.warningText} />
                  <T size={12} weight="medium" color={c.warningText}>
                    Private note · @ to mention
                  </T>
                  <Icon name="x" size={12} color={c.warningText} />
                </Glass>
              </Pressable>
            ) : null}
            {macro?.actions.length ? (
              <Pressable onPress={() => setMacro(null)}>
                <Glass style={chip}>
                  <Icon name="zap" size={12} color={c.primary} />
                  <T size={12}>Macro actions run on send</T>
                  <Icon name="x" size={12} />
                </Glass>
              </Pressable>
            ) : null}
            {files.map((f, i) => (
              <Pressable key={f.uri + i} onPress={() => setFiles((all) => all.filter((_, j) => j !== i))}>
                <Glass style={chip}>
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
                onChangeText={onChangeText}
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
