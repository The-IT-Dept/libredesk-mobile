import type { Feather } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { ComponentProps } from 'react';
import { View } from 'react-native';

import { OnboardingScreen } from '@/components/onboarding';
import { Button, Icon, T } from '@/components/ui';
import { radius, useColors } from '@/lib/theme';

const FEATURES: { icon: ComponentProps<typeof Feather>['name']; title: string; body: string }[] = [
  { icon: 'inbox', title: 'Every conversation', body: 'Email and WhatsApp from all your inboxes, in one place.' },
  { icon: 'bell', title: 'Never miss one', body: 'A push notification the moment something is assigned to you or a customer replies.' },
  { icon: 'zap', title: 'Reply on the go', body: 'Replies, private notes, macros, attachments, assignment and status.' },
];

export default function Welcome() {
  const c = useColors();
  const router = useRouter();
  return (
    <OnboardingScreen
      title="Your helpdesk, in your pocket"
      subtitle="Libredesk for agents. Pick up conversations wherever you are."
      actions={<Button label="Get started" onPress={() => router.push('/server')} />}>
      <View style={{ gap: 18, marginTop: 8 }}>
        {FEATURES.map((f) => (
          <View key={f.title} style={{ flexDirection: 'row', gap: 14 }}>
            <View style={{ width: 40, height: 40, borderRadius: radius.md, backgroundColor: c.secondary, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={f.icon} size={19} color={c.primary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T weight="semibold">{f.title}</T>
              <T size={14} muted style={{ lineHeight: 20 }}>
                {f.body}
              </T>
            </View>
          </View>
        ))}
      </View>
    </OnboardingScreen>
  );
}
