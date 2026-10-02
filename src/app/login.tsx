import { Image } from 'expo-image';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, useColorScheme, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, T } from '@/components/ui';
import { DEFAULT_SERVER } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fonts, radius, useColors } from '@/lib/theme';

export default function Login() {
  const c = useColors();
  const dark = useColorScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const { login } = useAuth();
  const [server, setServer] = useState(DEFAULT_SERVER);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showServer, setShowServer] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await login(server, email, password);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const input = {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.input,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: c.foreground,
    backgroundColor: c.card,
  } as const;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, paddingTop: insets.top + 24, gap: 14 }} keyboardShouldPersistTaps="handled">
        <View style={{ alignItems: 'center', marginBottom: 24, gap: 10 }}>
          <Image source={dark ? require('@/assets/brand/wordmark-dark.png') : require('@/assets/brand/wordmark.png')} style={{ width: 200, height: 38 }} contentFit="contain" />
          <T muted>Sign in to your helpdesk</T>
        </View>
        <View style={{ gap: 6 }}>
          <T size={13} weight="medium">
            Email
          </T>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="username"
            placeholder="you@company.com"
            placeholderTextColor={c.foregroundLighter}
            style={input}
          />
        </View>
        <View style={{ gap: 6 }}>
          <T size={13} weight="medium">
            Password
          </T>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            onSubmitEditing={submit}
            style={input}
          />
        </View>
        {showServer ? (
          <View style={{ gap: 6 }}>
            <T size={13} weight="medium">
              Server
            </T>
            <TextInput value={server} onChangeText={setServer} autoCapitalize="none" autoCorrect={false} keyboardType="url" style={input} />
          </View>
        ) : null}
        {error ? (
          <T size={14} color={c.destructive}>
            {error}
          </T>
        ) : null}
        <Button label="Sign in" onPress={submit} loading={busy} disabled={!email || !password} style={{ marginTop: 6 }} />
        <Pressable onPress={() => setShowServer((s) => !s)} style={{ alignItems: 'center', padding: 8 }}>
          <T size={13} muted>
            {showServer ? 'Hide server' : server.replace(/^https?:\/\//, '')}
          </T>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
