import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';

import { Button, ChannelIcon, Icon, T } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { textToHtml } from '@/lib/format';
import { useTeams } from '@/lib/queries';
import { fonts, radius, useColors } from '@/lib/theme';

type Inbox = { id: number; name: string; channel: string; enabled: boolean };
type Contact = { id: number; first_name: string; last_name: string | null; email: string | null; phone_number: string | null; phone_number_country_code: string | null };
type Template = { id: number; name: string; status: string; body_content: string };

// New outbound conversation: an email, or a WhatsApp message started with an approved template.
export default function Compose() {
  const c = useColors();
  const router = useRouter();
  const qc = useQueryClient();
  const { contact_id } = useLocalSearchParams<{ contact_id?: string }>();
  const preset = useQuery({ queryKey: ['contact', contact_id], enabled: !!contact_id, queryFn: () => api<Contact>(`/api/v1/contacts/${contact_id}`) });
  const { user } = useAuth();
  const { data: teams } = useTeams();
  const inboxes = useQuery({ queryKey: ['inboxes'], queryFn: () => api<Inbox[]>('/api/v1/inboxes') });
  const usable = (inboxes.data ?? []).filter((i) => i.enabled && (i.channel === 'email' || i.channel === 'whatsapp'));
  const [inboxId, setInboxId] = useState<number | null>(null);
  const inbox = usable.find((i) => i.id === inboxId) ?? usable[0];
  const whatsapp = inbox?.channel === 'whatsapp';

  const [query, setQuery] = useState('');
  const [picked, setContact] = useState<Contact | null | undefined>(undefined);
  // A contact passed in from the contact page is the default until another is picked or cleared.
  const contact = picked === undefined ? (preset.data ?? null) : picked;
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phoneCountry, setPhoneCountry] = useState('AU');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [cc, setCc] = useState('');
  const [assignMe, setAssignMe] = useState(true);
  const [teamId, setTeamId] = useState<number | null>(null);
  const [templateId, setTemplateId] = useState<number | null>(null);
  const [params, setParams] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);

  const found = useQuery({
    queryKey: ['contact-search', query],
    enabled: !contact && query.trim().length >= 3,
    queryFn: () => api<Contact[]>('/api/v1/contacts/search', { query: { query: query.trim(), limit: 8 } }),
  });
  const templates = useQuery({
    queryKey: ['templates', inbox?.id],
    enabled: !!inbox && whatsapp,
    queryFn: () => api<Template[]>('/api/v1/whatsapp/templates', { query: { inbox_id: inbox!.id } }),
  });
  const approved = (templates.data ?? []).filter((t) => t.status === 'APPROVED');
  const template = approved.find((t) => t.id === templateId);
  const templateVars = template ? [...new Set([...template.body_content.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]))] : [];

  async function send() {
    if (!inbox) return;
    setSending(true);
    try {
      const typed = query.trim();
      const base: Record<string, unknown> = {
        inbox_id: inbox.id,
        initiator: 'agent',
        agent_id: assignMe ? user!.id : 0,
        team_id: teamId ?? 0,
        first_name: contact?.first_name ?? firstName.trim(),
        last_name: contact?.last_name ?? lastName.trim(),
        ...(contact ? { contact_id: contact.id, reuse_contact: true } : {}),
      };
      if (whatsapp) {
        if (!template) throw new Error('Pick a template: WhatsApp conversations start with an approved template.');
        const p: Record<string, string> = {};
        for (const k of templateVars) p[`body:${k}`] = params[k] ?? '';
        Object.assign(base, {
          phone_number: contact?.phone_number ?? typed,
          phone_number_country_code: contact?.phone_number_country_code || phoneCountry.trim().toUpperCase(),
          whatsapp_template_id: template.id,
          whatsapp_template_params: p,
        });
      } else {
        Object.assign(base, {
          contact_email: contact?.email ?? typed,
          subject: subject.trim(),
          content: textToHtml(body.trim()),
          cc: cc.split(/[,\s]+/).filter(Boolean),
        });
      }
      const conv = await api<{ uuid: string }>('/api/v1/conversations', { method: 'POST', body: base });
      qc.invalidateQueries({ queryKey: ['lists'] });
      router.back();
      router.push({ pathname: '/conversation/[uuid]', params: { uuid: conv.uuid } });
    } catch (e) {
      Alert.alert('Not sent', (e as Error).message);
    } finally {
      setSending(false);
    }
  }

  const card = { backgroundColor: c.card, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, overflow: 'hidden' } as const;
  const row = { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 46, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border } as const;
  const input = { flex: 1, color: c.foreground, fontFamily: fonts.regular, fontSize: 15, paddingVertical: 12 } as const;
  const label = (t: string) => (
    <T muted style={{ width: 64 }}>
      {t}
    </T>
  );
  const ready = !!inbox && (contact || query.trim()) && (contact || firstName.trim()) && (whatsapp ? !!template && templateVars.every((k) => params[k]) : body.trim() && subject.trim());

  return (
    <>
      <Stack.Screen options={{ title: 'New conversation' }} />
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button icon="xmark" onPress={() => router.back()} />
      </Stack.Toolbar>
      <KeyboardAwareScrollView bottomOffset={24} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {usable.map((i) => (
            <Pressable
              key={i.id}
              onPress={() => {
                setInboxId(i.id);
                setTemplateId(null);
              }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.full, backgroundColor: inbox?.id === i.id ? c.primary : c.secondary }}>
              <ChannelIcon channel={i.channel} color={inbox?.id === i.id ? c.primaryForeground : undefined} />
              <T size={13} weight="medium" color={inbox?.id === i.id ? c.primaryForeground : c.foreground}>
                {i.name}
              </T>
            </Pressable>
          ))}
        </ScrollView>

        <View style={card}>
          <View style={[row, { borderTopWidth: 0 }]}>
            {label('To')}
            {contact ? (
              <Pressable onPress={() => setContact(null)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 12 }}>
                <T weight="medium">{[contact.first_name, contact.last_name].filter(Boolean).join(' ')}</T>
                <T size={13} muted numberOfLines={1} style={{ flex: 1 }}>
                  {whatsapp ? contact.phone_number : contact.email}
                </T>
                <Icon name="x" size={14} />
              </Pressable>
            ) : (
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={whatsapp ? 'Search contacts or enter a mobile number' : 'Search contacts or enter an email'}
                placeholderTextColor={c.foregroundLighter}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType={whatsapp ? 'phone-pad' : 'email-address'}
                style={input}
              />
            )}
          </View>
          {!contact && found.data?.length
            ? found.data.map((ct) => (
                <Pressable key={ct.id} onPress={() => setContact(ct)} style={row}>
                  <Icon name="user" size={15} color={c.primary} />
                  <T style={{ flex: 1 }} numberOfLines={1}>
                    {[ct.first_name, ct.last_name].filter(Boolean).join(' ')}{' '}
                    <T size={13} muted>
                      {whatsapp ? ct.phone_number : ct.email}
                    </T>
                  </T>
                </Pressable>
              ))
            : null}
          {!contact ? (
            <>
              <View style={row}>
                {label('Name')}
                <TextInput value={firstName} onChangeText={setFirstName} placeholder="First name (new contact)" placeholderTextColor={c.foregroundLighter} style={input} />
                <TextInput value={lastName} onChangeText={setLastName} placeholder="Last name" placeholderTextColor={c.foregroundLighter} style={input} />
              </View>
              {whatsapp ? (
                <View style={row}>
                  {label('Country')}
                  <TextInput value={phoneCountry} onChangeText={setPhoneCountry} autoCapitalize="characters" maxLength={2} style={input} />
                </View>
              ) : null}
            </>
          ) : null}
          {!whatsapp ? (
            <>
              <View style={row}>
                {label('Cc')}
                <TextInput value={cc} onChangeText={setCc} placeholder="Optional" placeholderTextColor={c.foregroundLighter} autoCapitalize="none" keyboardType="email-address" style={input} />
              </View>
              <View style={row}>
                {label('Subject')}
                <TextInput value={subject} onChangeText={setSubject} placeholder="Subject" placeholderTextColor={c.foregroundLighter} style={input} />
              </View>
            </>
          ) : null}
        </View>

        {whatsapp ? (
          <View style={{ gap: 8 }}>
            <T size={12} weight="medium" muted style={{ textTransform: 'uppercase', marginHorizontal: 4 }}>
              Template
            </T>
            {approved.map((t) => (
              <Pressable key={t.id} onPress={() => setTemplateId(t.id)} style={{ padding: 12, borderRadius: radius.lg, backgroundColor: templateId === t.id ? c.primary + '18' : c.secondary, borderWidth: 1, borderColor: templateId === t.id ? c.primary : 'transparent', gap: 4 }}>
                <T weight="medium">{t.name}</T>
                <T size={13} muted numberOfLines={3}>
                  {t.body_content}
                </T>
              </Pressable>
            ))}
            {!approved.length && !templates.isLoading ? <T muted>No approved templates for this number yet.</T> : null}
            {templateVars.map((k) => (
              <TextInput
                key={k}
                value={params[k] ?? ''}
                onChangeText={(v) => setParams((s) => ({ ...s, [k]: v }))}
                placeholder={`{{${k}}}`}
                placeholderTextColor={c.foregroundLighter}
                style={[card, { paddingHorizontal: 14, paddingVertical: 12, color: c.foreground, fontFamily: fonts.regular, fontSize: 15 }]}
              />
            ))}
          </View>
        ) : (
          <TextInput
            value={body}
            onChangeText={setBody}
            placeholder="Message"
            placeholderTextColor={c.foregroundLighter}
            multiline
            style={[card, { minHeight: 160, padding: 14, color: c.foreground, fontFamily: fonts.regular, fontSize: 15, textAlignVertical: 'top' }]}
          />
        )}

        <View style={card}>
          <View style={[row, { borderTopWidth: 0 }]}>
            <T style={{ flex: 1 }}>Assign to me</T>
            <Switch value={assignMe} onValueChange={setAssignMe} trackColor={{ true: c.primary }} />
          </View>
          <View style={[row, { flexWrap: 'wrap', paddingVertical: 10 }]}>
            {label('Team')}
            {(teams ?? []).map((t) => (
              <Pressable key={t.id} onPress={() => setTeamId(teamId === t.id ? null : t.id)} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.full, backgroundColor: teamId === t.id ? c.primary : c.secondary }}>
                <T size={12} weight="medium" color={teamId === t.id ? c.primaryForeground : c.foreground}>
                  {`${t.emoji ?? ''} ${t.name}`.trim()}
                </T>
              </Pressable>
            ))}
          </View>
        </View>

        <Button label={whatsapp ? 'Send template' : 'Send email'} icon="send" onPress={send} loading={sending} disabled={!ready} />
      </KeyboardAwareScrollView>
    </>
  );
}
