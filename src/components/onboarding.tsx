import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useColors } from '@/lib/theme';
import { T } from './ui';

// Shared frame for the onboarding screens: the Libredesk mark, a title, content, and actions
// pinned to the bottom.
export function OnboardingScreen({ title, subtitle, children, actions }: { title: string; subtitle?: string; children?: ReactNode; actions?: ReactNode }) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingTop: insets.top + 48, gap: 24 }} keyboardShouldPersistTaps="handled">
        <View style={{ width: 64, height: 64, borderRadius: 16, backgroundColor: '#131413', alignItems: 'center', justifyContent: 'center' }}>
          <Image source={require('@/assets/brand/splash.png')} style={{ width: 64, height: 64 }} contentFit="contain" />
        </View>
        <View style={{ gap: 8 }}>
          <T weight="bold" size={28} style={{ letterSpacing: -0.5 }}>
            {title}
          </T>
          {subtitle ? (
            <T size={16} muted style={{ lineHeight: 22 }}>
              {subtitle}
            </T>
          ) : null}
        </View>
        {children}
      </ScrollView>
      {actions ? <View style={{ paddingHorizontal: 24, paddingTop: 12, paddingBottom: insets.bottom + 16, gap: 8 }}>{actions}</View> : null}
    </KeyboardAvoidingView>
  );
}
