import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { OnboardingScreen } from '@/components/onboarding';
import { Button, T } from '@/components/ui';
import { useAuth, type ServerInfo } from '@/lib/auth';
import { fonts, radius, useColors } from '@/lib/theme';

export default function Login() {
  const c = useColors();
  const router = useRouter();
  const params = useLocalSearchParams<{ server?: string }>();
  const { login, savedServer } = useAuth();
  const server = useMemo<ServerInfo | null>(() => (params.server ? JSON.parse(params.server) : savedServer), [params.server, savedServer]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passwordRef = useRef<TextInput>(null);

  if (!server) return <Redirect href="/server" />;

  async function submit() {
    if (!server) return;
    setBusy(true);
    setError(null);
    try {
      await login(server, email, password);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  const input = {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: c.input,
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 13,
    fontFamily: fonts.regular,
    fontSize: 16,
    color: c.foreground,
    backgroundColor: c.card,
  } as const;

  return (
    <OnboardingScreen
      title={`Sign in to ${server.siteName}`}
      actions={
        <>
          <Button label="Sign in" onPress={submit} loading={busy} disabled={!email || !password} />
          <Pressable onPress={() => router.replace('/server')} style={{ alignItems: 'center', padding: 10 }}>
            <T size={13} muted>
              {server.url.replace(/^https?:\/\//, '')} · <T size={13} color={c.primary}>Change</T>
            </T>
          </Pressable>
        </>
      }>
      <View style={{ gap: 14 }}>
        {!server.localLogin ? (
          <T size={14} color={c.warningText}>
            This helpdesk uses single sign-on, which the app doesn&apos;t support yet. Ask an admin to enable password login.
          </T>
        ) : null}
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
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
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
            ref={passwordRef}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={submit}
            style={input}
          />
        </View>
        {error ? (
          <T size={14} color={c.destructive}>
            {error}
          </T>
        ) : null}
      </View>
    </OnboardingScreen>
  );
}
