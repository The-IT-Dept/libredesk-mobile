import { Feather, FontAwesome } from '@expo/vector-icons';
import { GlassView } from 'expo-glass-effect';
import { Image } from 'expo-image';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { absoluteUrl } from '@/lib/api';
import { hasGlass } from '@/lib/glass';
import { initials } from '@/lib/format';
import { fonts, radius, useColors } from '@/lib/theme';
import type { Person } from '@/lib/types';

type Weight = 'regular' | 'medium' | 'semibold' | 'bold';

export function T({
  weight = 'regular',
  size = 15,
  color,
  muted,
  style,
  ...props
}: TextProps & { weight?: Weight; size?: number; color?: string; muted?: boolean; style?: StyleProp<TextStyle> }) {
  const c = useColors();
  return (
    <Text
      {...props}
      style={[{ fontFamily: fonts[weight], fontSize: size, color: color ?? (muted ? c.mutedForeground : c.foreground) }, style]}
    />
  );
}

export function Icon({ name, size = 18, color, style }: { name: ComponentProps<typeof Feather>['name']; size?: number; color?: string; style?: any }) {
  const c = useColors();
  return <Feather name={name} size={size} color={color ?? c.mutedForeground} style={style} />;
}

export function ChannelIcon({ channel, size = 12, color }: { channel: string; size?: number; color?: string }) {
  const c = useColors();
  if (channel === 'whatsapp') return <FontAwesome name="whatsapp" size={size + 1} color={color ?? c.mutedForeground} />;
  return <Feather name={channel === 'email' ? 'mail' : 'message-square'} size={size} color={color ?? c.mutedForeground} />;
}

export function Avatar({ person, size = 40 }: { person?: Person | null; size?: number }) {
  const c = useColors();
  const uri = absoluteUrl(person?.avatar_url);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: c.muted,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: c.border,
      }}>
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size }} />
      ) : (
        <T weight="medium" size={size * 0.36} muted>
          {initials(person)}
        </T>
      )}
    </View>
  );
}

// Libredesk's 3-bar priority signal: Low 1 bar, Medium 2, High 3.
export function PriorityBars({ priority }: { priority?: string | null }) {
  const c = useColors();
  const level = priority === 'High' ? 3 : priority === 'Medium' ? 2 : priority === 'Low' ? 1 : 0;
  if (!level) return null;
  const color = level === 3 ? c.destructive : level === 2 ? c.warningText : c.mutedForeground;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 1.5, height: 11 }}>
      {[4, 7, 10].map((h, i) => (
        <View key={h} style={{ width: 2.5, height: h, borderRadius: 1, backgroundColor: i < level ? color : c.border }} />
      ))}
    </View>
  );
}

export function Pill({ label, tone = 'primary', style }: { label: string; tone?: 'primary' | 'muted' | 'warning' | 'destructive'; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const bg = tone === 'primary' ? c.primary : tone === 'muted' ? c.muted : tone === 'warning' ? c.warning + '22' : c.destructive + '1A';
  const fg = tone === 'primary' ? c.primaryForeground : tone === 'muted' ? c.mutedForeground : tone === 'warning' ? c.warningText : c.destructive;
  return (
    <View style={[{ backgroundColor: bg, borderRadius: radius.sm, paddingHorizontal: 8, paddingVertical: 3 }, style]}>
      <T size={12} weight="medium" color={fg}>
        {label}
      </T>
    </View>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  icon,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'destructive';
  loading?: boolean;
  disabled?: boolean;
  icon?: ComponentProps<typeof Feather>['name'];
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const fg = variant === 'primary' ? c.primaryForeground : variant === 'destructive' ? c.destructive : c.foreground;
  const content = (
    <>
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Feather name={icon} size={16} color={fg} /> : null}
      <T weight="semibold" color={fg}>
        {label}
      </T>
    </>
  );
  const shape = { borderRadius: radius.full, paddingVertical: 14, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 } as const;

  // iOS 26: capsule Liquid Glass buttons, tinted Libredesk green for the primary action.
  if (hasGlass && variant !== 'ghost') {
    return (
      <Pressable onPress={onPress} disabled={disabled || loading} style={[{ opacity: disabled ? 0.5 : 1 }, style]}>
        <GlassView glassEffectStyle="regular" isInteractive tintColor={variant === 'primary' ? c.primary : undefined} style={shape}>
          {content}
        </GlassView>
      </Pressable>
    );
  }
  const bg = variant === 'primary' ? c.primary : variant === 'secondary' ? c.secondary : 'transparent';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        shape,
        {
          backgroundColor: bg,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
          borderWidth: variant === 'secondary' ? StyleSheet.hairlineWidth : 0,
          borderColor: c.border,
        },
        style,
      ]}>
      {content}
    </Pressable>
  );
}

export function Empty({ icon = 'inbox', title, subtitle }: { icon?: ComponentProps<typeof Feather>['name']; title: string; subtitle?: string }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 64, paddingHorizontal: 32, gap: 8 }}>
      <Icon name={icon} size={28} />
      <T weight="medium" size={16}>
        {title}
      </T>
      {subtitle ? (
        <T muted size={14} style={{ textAlign: 'center' }}>
          {subtitle}
        </T>
      ) : null}
    </View>
  );
}

export type SheetOption = { key: string; label: string; icon?: ComponentProps<typeof Feather>['name']; selected?: boolean; destructive?: boolean; hint?: string };

// Bottom sheet with a list of options (assign, status, priority, macros...).
export function Sheet({
  visible,
  title,
  options,
  onSelect,
  onClose,
  header,
}: {
  visible: boolean;
  title: string;
  options: SheetOption[];
  onSelect: (key: string) => void;
  onClose: () => void;
  header?: ReactNode;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: '#0006' }} onPress={onClose} />
      <View
        style={{
          backgroundColor: c.card,
          borderTopLeftRadius: 16,
          borderTopRightRadius: 16,
          paddingBottom: insets.bottom + 8,
          maxHeight: '75%',
          borderTopWidth: StyleSheet.hairlineWidth,
          borderColor: c.border,
        }}>
        <View style={{ alignItems: 'center', paddingTop: 8 }}>
          <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: c.border }} />
        </View>
        <T weight="semibold" size={16} style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 }}>
          {title}
        </T>
        {header}
        <ScrollView keyboardShouldPersistTaps="handled">
          {options.map((o) => (
            <Pressable
              key={o.key}
              onPress={() => onSelect(o.key)}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                paddingHorizontal: 20,
                paddingVertical: 14,
                backgroundColor: pressed ? c.accent : 'transparent',
              })}>
              {o.icon ? <Icon name={o.icon} color={o.destructive ? c.destructive : undefined} /> : null}
              <View style={{ flex: 1 }}>
                <T color={o.destructive ? c.destructive : undefined}>{o.label}</T>
                {o.hint ? (
                  <T size={12} muted numberOfLines={2}>
                    {o.hint}
                  </T>
                ) : null}
              </View>
              {o.selected ? <Icon name="check" color={c.primary} /> : null}
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

// SLA countdown chip (amber while running, red once overdue).
export function SlaChip({ label, overdue }: { label: string; overdue: boolean }) {
  const c = useColors();
  const tone = overdue ? c.destructive : c.warningText;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingVertical: 2, borderRadius: radius.sm, borderWidth: StyleSheet.hairlineWidth, borderColor: tone + '55', backgroundColor: tone + '14' }}>
      <Feather name={overdue ? 'alert-circle' : 'clock'} size={11} color={tone} />
      <T size={11} weight="medium" color={tone}>
        {label}
      </T>
    </View>
  );
}
