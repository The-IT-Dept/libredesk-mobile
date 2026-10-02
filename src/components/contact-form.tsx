import { StyleSheet, TextInput, View } from 'react-native';

import type { ContactFields } from '@/lib/contacts';
import { fonts, radius, useColors } from '@/lib/theme';
import { T } from './ui';

// Name, email and phone fields shared by the new-contact sheet and the contact page.
export function ContactForm({ value, onChange }: { value: ContactFields; onChange: (v: ContactFields) => void }) {
  const c = useColors();
  const row = { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 46, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.border } as const;
  const input = { flex: 1, color: c.foreground, fontFamily: fonts.regular, fontSize: 15, paddingVertical: 12 } as const;
  const field = (key: keyof ContactFields, label: string, props: object = {}, first = false) => (
    <View style={[row, first && { borderTopWidth: 0 }]}>
      <T muted style={{ width: 90 }}>
        {label}
      </T>
      <TextInput value={value[key]} onChangeText={(v) => onChange({ ...value, [key]: v })} placeholderTextColor={c.foregroundLighter} style={input} {...props} />
    </View>
  );
  return (
    <View style={{ backgroundColor: c.card, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border, overflow: 'hidden' }}>
      {field('first_name', 'First name', { placeholder: 'Required', autoCapitalize: 'words' }, true)}
      {field('last_name', 'Last name', { autoCapitalize: 'words' })}
      {field('email', 'Email', { autoCapitalize: 'none', autoCorrect: false, keyboardType: 'email-address' })}
      {field('phone_number', 'Phone', { keyboardType: 'phone-pad', placeholder: 'e.g. 0412 345 678' })}
      {field('phone_number_country_code', 'Country', { autoCapitalize: 'characters', maxLength: 2, placeholder: 'AU' })}
    </View>
  );
}
