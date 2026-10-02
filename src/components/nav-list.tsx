import type { Feather } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { radius, useColors } from '@/lib/theme';
import { Icon, T } from './ui';

export type NavItem = { key: string; label: string; icon?: ComponentProps<typeof Feather>['name']; emoji?: string | null; count?: number; onPress: () => void };

// Grouped, iOS-settings style list of destinations.
export function NavList({ sections, footer }: { sections: { title: string; items: NavItem[] }[]; footer?: ReactNode }) {
  const c = useColors();
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: c.background }} contentContainerStyle={{ padding: 16, gap: 20 }}>
      {sections
        .filter((s) => s.items.length)
        .map((s) => (
          <View key={s.title} style={{ gap: 6 }}>
            <T size={12} weight="medium" muted style={{ textTransform: 'uppercase', letterSpacing: 0.5, marginLeft: 4 }}>
              {s.title}
            </T>
            <View style={{ backgroundColor: c.card, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, overflow: 'hidden' }}>
              {s.items.map((it, i) => (
                <Pressable
                  key={it.key}
                  onPress={it.onPress}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    paddingHorizontal: 14,
                    paddingVertical: 13,
                    backgroundColor: pressed ? c.accent : 'transparent',
                    borderTopWidth: i ? StyleSheet.hairlineWidth : 0,
                    borderColor: c.border,
                  })}>
                  {it.emoji ? <T size={17}>{it.emoji}</T> : <Icon name={it.icon ?? 'inbox'} color={c.primary} />}
                  <T style={{ flex: 1 }}>{it.label}</T>
                  {it.count ? (
                    <T size={14} muted style={{ fontVariant: ['tabular-nums'] }}>
                      {it.count}
                    </T>
                  ) : null}
                  <Icon name="chevron-right" size={16} />
                </Pressable>
              ))}
            </View>
          </View>
        ))}
      {footer}
    </ScrollView>
  );
}
