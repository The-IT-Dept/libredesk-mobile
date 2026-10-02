import Constants from 'expo-constants';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';

import { Avatar, Button, Icon, T } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fullName } from '@/lib/format';
import { pushStatus, registerForPush } from '@/lib/push';
import { radius, useColors } from '@/lib/theme';

export default function Me() {
  const c = useColors();
  const { user, server, logout, refreshUser } = useAuth();
  const [push, setPush] = useState(pushStatus());
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const away = user?.availability_status === 'away_manual';

  async function setAway(v: boolean) {
    try {
      await api('/api/v1/agents/me/availability', { method: 'PUT', body: { status: v ? 'away_manual' : 'online' } });
      await refreshUser();
    } catch (e) {
      Alert.alert('Could not update', (e as Error).message);
    }
  }

  const card = { backgroundColor: c.card, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, padding: 16, gap: 12 } as const;

  return (
    <>
      <Stack.Screen options={{ title: 'Me' }} />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, gap: 16 }} style={{ backgroundColor: c.background }}>
        <Pressable onPress={() => router.push('/me/profile')} style={[card, { flexDirection: 'row', alignItems: 'center' }]}>
          <Avatar person={user} size={52} />
          <View style={{ flex: 1 }}>
            <T weight="semibold" size={17}>
              {fullName(user)}
            </T>
            <T muted size={13}>
              {user?.email}
            </T>
            <T muted size={12}>
              {user?.roles?.join(', ')}
            </T>
          </View>
          <Icon name="chevron-right" />
        </Pressable>

        <View style={card}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ flex: 1 }}>
              <T weight="medium">Away</T>
              <T size={12} muted>
                While away, round robin skips you.
              </T>
            </View>
            <Switch value={away} onValueChange={setAway} trackColor={{ true: c.warning }} />
          </View>
          <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <T weight="medium">Push notifications</T>
              <T size={12} muted>
                {push === 'registered'
                  ? 'On for this device'
                  : push === 'denied'
                    ? 'Blocked: allow them in Settings'
                    : push === 'unsupported'
                      ? 'Not available on a simulator'
                      : push === 'error'
                        ? "Couldn't register with Expo"
                        : 'Not set up yet'}
              </T>
            </View>
            <Button
              label="Retry"
              variant="secondary"
              loading={busy}
              onPress={async () => {
                setBusy(true);
                setPush(await registerForPush());
                setBusy(false);
              }}
            />
          </View>
        </View>

        <Pressable onPress={() => router.push('/me/notifications')} style={[card, { flexDirection: 'row', alignItems: 'center' }]}>
          <View style={{ flex: 1 }}>
            <T weight="medium">Notification settings</T>
            <T size={12} muted>
              Choose what reaches your phone
            </T>
          </View>
          <Icon name="chevron-right" />
        </Pressable>

        <View style={card}>
          <T size={12} muted>
            Server
          </T>
          <T>{server?.replace(/^https?:\/\//, '')}</T>
          <T size={12} muted>
            Teams
          </T>
          <T>{user?.teams?.map((t) => `${t.emoji ?? ''} ${t.name}`.trim()).join(', ') || 'None'}</T>
        </View>

        <Button label="Sign out" variant="destructive" icon="log-out" onPress={() => Alert.alert('Sign out?', undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign out', style: 'destructive', onPress: logout }])} />
        <T size={11} muted style={{ textAlign: 'center' }}>
          Libredesk for The IT Dept · v{Constants.expoConfig?.version}
        </T>
      </ScrollView>
    </>
  );
}
