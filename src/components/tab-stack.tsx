import { Stack } from 'expo-router';
import { Platform } from 'react-native';

import { fonts, useColors } from '@/lib/theme';

// Native stack for each tab. On iOS the header is transparent so the system Liquid Glass nav bar
// floats over the scrolling content; elsewhere it's a solid Libredesk header.
export function TabStack() {
  const c = useColors();
  const ios = Platform.OS === 'ios';
  return (
    <Stack
      screenOptions={{
        headerLargeTitle: true,
        headerTransparent: ios,
        headerShadowVisible: false,
        headerLargeTitleShadowVisible: false,
        headerStyle: ios ? undefined : { backgroundColor: c.background },
        headerTintColor: c.primary,
        headerTitleStyle: { fontFamily: fonts.semibold, color: c.foreground },
        headerLargeTitleStyle: { fontFamily: fonts.bold, color: c.foreground },
        contentStyle: { backgroundColor: c.background },
      }}
    />
  );
}
