import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { OnboardingScreen } from '@/components/onboarding';
import { Button, T } from '@/components/ui';
import { DEFAULT_SERVER } from '@/lib/api';
import { probeServer, useAuth } from '@/lib/auth';
import { fonts, radius, useColors } from '@/lib/theme';

export default function Server() {
  const c = useColors();
  const router = useRouter();
  const { savedServer } = useAuth();
  const [url, setUrl] = useState((savedServer?.url ?? DEFAULT_SERVER).replace(/^https:\/\//, ''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function next() {
    setBusy(true);
    setError(null);
    try {
      const info = await probeServer(url);
      router.push({ pathname: '/login', params: { server: JSON.stringify(info) } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <OnboardingScreen
      title="Connect to your helpdesk"
      subtitle="Enter the address you use for Libredesk in your browser."
      actions={<Button label="Continue" onPress={next} loading={busy} disabled={!url.trim()} />}>
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: error ? c.destructive : c.input, borderRadius: radius.sm, backgroundColor: c.card, paddingHorizontal: 12 }}>
          <T muted>https://</T>
          <TextInput
            value={url}
            onChangeText={(v) => setUrl(v.replace(/^https?:\/\//, ''))}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            returnKeyType="go"
            onSubmitEditing={next}
            placeholder="support.yourcompany.com"
            placeholderTextColor={c.foregroundLighter}
            style={{ flex: 1, paddingVertical: 13, fontFamily: fonts.regular, fontSize: 16, color: c.foreground }}
          />
        </View>
        {error ? (
          <T size={14} color={c.destructive}>
            {error}
          </T>
        ) : (
          <T size={13} muted>
            The IT Dept agents: support.theitdept.au
          </T>
        )}
      </View>
    </OnboardingScreen>
  );
}
