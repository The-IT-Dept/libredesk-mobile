import { useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { Avatar, Button, T } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fonts, radius, useColors } from '@/lib/theme';

// Your name and avatar (PUT /api/v1/agents/me, multipart like the web profile page).
export default function Profile() {
  const c = useColors();
  const router = useRouter();
  const qc = useQueryClient();
  const { user, refreshUser } = useAuth();
  const [first, setFirst] = useState(user?.first_name ?? '');
  const [last, setLast] = useState(user?.last_name ?? '');
  const [photo, setPhoto] = useState<{ uri: string; name: string; type: string } | null>(null);
  const [saving, setSaving] = useState(false);

  async function pickPhoto() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (!r.canceled) {
      const a = r.assets[0];
      setPhoto({ uri: a.uri, name: a.fileName ?? 'avatar.jpg', type: a.mimeType ?? 'image/jpeg' });
    }
  }

  async function save() {
    setSaving(true);
    try {
      const form = new FormData();
      form.append('first_name', first.trim());
      form.append('last_name', last.trim());
      if (photo) form.append('files', photo as any);
      await api('/api/v1/agents/me', { method: 'PUT', body: form });
      await refreshUser();
      qc.invalidateQueries({ queryKey: ['agents'] });
      router.back();
    } catch (e) {
      Alert.alert('Could not save', (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const input = { borderWidth: StyleSheet.hairlineWidth, borderColor: c.input, borderRadius: radius.sm, padding: 12, color: c.foreground, fontFamily: fonts.regular, fontSize: 16, backgroundColor: c.card } as const;

  return (
    <>
      <Stack.Screen options={{ title: 'Profile', headerLargeTitle: false }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, gap: 16 }} style={{ backgroundColor: c.background }}>
        <Pressable onPress={pickPhoto} style={{ alignItems: 'center', gap: 8 }}>
          <Avatar person={photo ? { first_name: first, avatar_url: photo.uri } : user} size={96} />
          <T size={13} color={c.primary}>
            Change photo
          </T>
        </Pressable>
        <View style={{ gap: 6 }}>
          <T size={13} weight="medium">
            First name
          </T>
          <TextInput value={first} onChangeText={setFirst} style={input} />
        </View>
        <View style={{ gap: 6 }}>
          <T size={13} weight="medium">
            Last name
          </T>
          <TextInput value={last} onChangeText={setLast} style={input} />
        </View>
        <Button label="Save" onPress={save} loading={saving} disabled={!first.trim()} />
      </ScrollView>
    </>
  );
}
