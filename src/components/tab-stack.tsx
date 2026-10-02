import { Stack } from 'expo-router';

import { fonts, useColors } from '@/lib/theme';

// Native stack for each tab: large titles, Libredesk colours and Geist.
export function TabStack() {
  const c = useColors();
  return (
    <Stack
      screenOptions={{
        headerLargeTitle: true,
        headerTransparent: false,
        headerShadowVisible: false,
        headerLargeTitleShadowVisible: false,
        headerStyle: { backgroundColor: c.background },
        headerTintColor: c.primary,
        headerTitleStyle: { fontFamily: fonts.semibold, color: c.foreground },
        headerLargeTitleStyle: { fontFamily: fonts.bold, color: c.foreground },
        contentStyle: { backgroundColor: c.background },
      }}
    />
  );
}
