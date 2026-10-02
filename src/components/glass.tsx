import { GlassContainer, GlassView } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { hasGlass } from '@/lib/glass';
import { useColors } from '@/lib/theme';

// Liquid Glass surface on iOS 26, a solid card elsewhere.
export function Glass({
  children,
  style,
  tint,
  interactive,
  fallback,
}: {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  tint?: string;
  interactive?: boolean;
  fallback?: string;
}) {
  const c = useColors();
  if (hasGlass) {
    return (
      <GlassView glassEffectStyle="regular" tintColor={tint} isInteractive={interactive} style={style}>
        {children}
      </GlassView>
    );
  }
  return <View style={[{ backgroundColor: fallback ?? tint ?? c.card, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border }, style]}>{children}</View>;
}

export function GlassGroup({ children, style, spacing = 8 }: { children: ReactNode; style?: StyleProp<ViewStyle>; spacing?: number }) {
  return hasGlass ? (
    <GlassContainer spacing={spacing} style={style}>
      {children}
    </GlassContainer>
  ) : (
    <View style={style}>{children}</View>
  );
}
