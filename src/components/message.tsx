import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { ActionSheetIOS, ActivityIndicator, Alert, Platform, Pressable, StyleSheet, View } from 'react-native';

import { clockTime, dayLabel, fileSize, fullName, htmlToText, splitQuoted } from '@/lib/format';
import { radius, useColors } from '@/lib/theme';
import type { Attachment, Message } from '@/lib/types';
import { EmailHtml } from './email-html';
import { Avatar, Icon, T } from './ui';

function stamp(iso: string) {
  const day = dayLabel(iso);
  return day === 'Today' ? clockTime(iso) : `${day}, ${clockTime(iso)}`;
}

function Attachments({ items }: { items: Attachment[] }) {
  const c = useColors();
  return (
    <View style={{ gap: 6, marginTop: 8 }}>
      {items.map((a) =>
        a.content_type.startsWith('image/') ? (
          <Pressable key={a.uuid} onPress={() => WebBrowser.openBrowserAsync(a.url)}>
            <Image source={{ uri: a.thumbnail_url || a.url }} style={{ width: 220, height: 160, borderRadius: radius.md, backgroundColor: c.muted }} contentFit="cover" />
          </Pressable>
        ) : (
          <Pressable
            key={a.uuid}
            onPress={() => WebBrowser.openBrowserAsync(a.url)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, backgroundColor: c.card }}>
            <Icon name={a.content_type.startsWith('audio/') ? 'music' : a.content_type.startsWith('video/') ? 'film' : 'file-text'} />
            <View style={{ flexShrink: 1 }}>
              <T size={13} weight="medium" numberOfLines={1}>
                {a.name}
              </T>
              <T size={11} muted>
                {fileSize(a.size)}
              </T>
            </View>
          </Pressable>
        ),
      )}
    </View>
  );
}

function Status({ m, onRetry }: { m: Message; onRetry: () => void }) {
  const c = useColors();
  if (m.type !== 'outgoing' || m.private) return null;
  if (m.status === 'pending') return <ActivityIndicator size="small" color={c.mutedForeground} style={{ transform: [{ scale: 0.6 }] }} />;
  if (m.status === 'failed')
    return (
      <Pressable onPress={onRetry} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Icon name="alert-circle" size={13} color={c.destructive} />
        <T size={11} color={c.destructive}>
          Failed · Retry
        </T>
      </Pressable>
    );
  const ps = m.meta?.provider_status;
  if (ps === 'read') return <Icon name="check-circle" size={12} color={c.success} />;
  if (ps === 'delivered') return <Icon name="check-circle" size={12} />;
  return <Icon name="check" size={12} color={c.success} />;
}

export function MessageBubble({ m, channel, onRetry, onDelete }: { m: Message; channel: string; onRetry: (m: Message) => void; onDelete?: (m: Message) => void }) {
  const c = useColors();
  const [showQuoted, setShowQuoted] = useState(false);

  if (m.type === 'activity') {
    return (
      <View style={{ alignItems: 'center', paddingVertical: 6, paddingHorizontal: 24 }}>
        <T size={13} muted style={{ textAlign: 'center' }}>
          {m.text_content || htmlToText(m.content)} · {clockTime(m.created_at)}
        </T>
      </View>
    );
  }

  const incoming = m.type === 'incoming';
  const text = m.content_type === 'text' ? m.content || m.text_content : htmlToText(m.content) || m.text_content || '';
  // Incoming emails keep their original layout; everything else is shown as text.
  const richEmail = channel === 'email' && incoming && m.content_type !== 'text' && /<(table|img|div|style|font|td)\b/i.test(m.content);

  // Long press: copy, retry a failed send, or delete a private note.
  function actions() {
    const opts: { label: string; run: () => void; destructive?: boolean }[] = [
      { label: 'Copy text', run: () => Clipboard.setStringAsync(text).then(() => Haptics.selectionAsync()) },
    ];
    if (m.status === 'failed') opts.push({ label: 'Retry sending', run: () => onRetry(m) });
    if (m.private && onDelete)
      opts.push({
        label: 'Delete note',
        destructive: true,
        run: () => Alert.alert('Delete this note?', undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => onDelete(m) }]),
      });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    if (Platform.OS === 'ios') {
      const destructive = opts.findIndex((o) => o.destructive);
      ActionSheetIOS.showActionSheetWithOptions(
        { options: [...opts.map((o) => o.label), 'Cancel'], cancelButtonIndex: opts.length, destructiveButtonIndex: destructive >= 0 ? destructive : undefined },
        (i) => i < opts.length && opts[i].run(),
      );
    } else {
      Alert.alert('Message', undefined, [...opts.map((o) => ({ text: o.label, onPress: o.run, style: o.destructive ? ('destructive' as const) : ('default' as const) })), { text: 'Cancel', style: 'cancel' as const }]);
    }
  }
  const [body, quoted] = channel === 'email' ? splitQuoted(text) : [text, ''];
  const files = (m.attachments ?? []).filter((a) => a.disposition !== 'inline');
  const bg = m.private ? c.private : incoming ? c.card : c.secondary;

  return (
    <View style={{ flexDirection: incoming ? 'row' : 'row-reverse', gap: 8, paddingHorizontal: 12, paddingVertical: 4, alignItems: 'flex-end' }}>
      <Avatar person={m.author} size={28} />
      <Pressable onLongPress={actions} delayLongPress={350} style={{ maxWidth: richEmail ? '88%' : '82%', flexShrink: 1, alignItems: incoming ? 'flex-start' : 'flex-end' }}>
        <T size={12} weight="medium" muted style={{ marginBottom: 3, marginHorizontal: 4 }}>
          {fullName(m.author)}
          {m.private ? ' · private note' : ''}
        </T>
        <View
          style={{
            backgroundColor: bg,
            borderRadius: radius.lg,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: m.status === 'failed' ? c.destructive : c.border,
            paddingHorizontal: 12,
            paddingTop: 8,
            paddingBottom: 6,
            opacity: m.status === 'pending' ? 0.6 : 1,
          }}>
          {channel === 'email' && incoming && m.meta?.subject ? (
            <T size={11} muted numberOfLines={1} style={{ marginBottom: 4 }}>
              {String(m.meta.subject)}
            </T>
          ) : null}
          {richEmail ? (
            <View style={{ width: 290 }}>
              <EmailHtml html={m.content} />
            </View>
          ) : body ? (
            <T size={15} style={{ lineHeight: 21 }}>
              {body}
            </T>
          ) : null}
          {quoted && !richEmail ? (
            <Pressable onPress={() => setShowQuoted((v) => !v)} hitSlop={8}>
              <T size={12} color={c.link} style={{ marginTop: 6 }}>
                {showQuoted ? 'Hide quoted text' : '••• Show quoted text'}
              </T>
              {showQuoted ? (
                <T size={13} muted selectable style={{ marginTop: 6, lineHeight: 18 }}>
                  {quoted}
                </T>
              ) : null}
            </Pressable>
          ) : null}
          {files.length ? <Attachments items={files} /> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 6, marginTop: 4 }}>
            {m.private ? <Icon name="lock" size={11} /> : null}
            <T size={11} muted>
              {stamp(m.created_at)}
            </T>
            <Status m={m} onRetry={() => onRetry(m)} />
          </View>
        </View>
      </Pressable>
    </View>
  );
}
