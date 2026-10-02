import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { OnboardingScreen } from '@/components/onboarding';
import { Button, Icon, T } from '@/components/ui';
import { enableMobileDefaults } from '@/lib/notification-prefs';
import { registerForPush } from '@/lib/push';
import { radius, useColors } from '@/lib/theme';

// Explains push before the system prompt, shown once after the first sign-in.
export default function NotificationsOnboarding() {
  const c = useColors();
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function enable() {
    setBusy(true);
    const status = await registerForPush().catch(() => null);
    if (status === 'registered') await enableMobileDefaults().catch(() => {});
    setBusy(false);
    router.back();
  }

  return (
    <OnboardingScreen
      title="Don't keep customers waiting"
      subtitle="Turn on notifications to hear about new conversations the moment they reach you."
      actions={
        <>
          <Button label="Turn on notifications" icon="bell" onPress={enable} loading={busy} />
          <Button label="Not now" variant="ghost" onPress={() => router.back()} />
        </>
      }>
      <View style={{ gap: 10, padding: 16, borderRadius: radius.lg, backgroundColor: c.secondary }}>
        {[
          ['user-check', 'A conversation is assigned to you'],
          ['message-circle', 'A customer replies to one of yours'],
          ['at-sign', 'A teammate mentions you in a note'],
          ['clock', 'An SLA is about to be missed'],
        ].map(([icon, text]) => (
          <View key={text} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Icon name={icon as any} color={c.primary} />
            <T>{text}</T>
          </View>
        ))}
      </View>
    </OnboardingScreen>
  );
}
