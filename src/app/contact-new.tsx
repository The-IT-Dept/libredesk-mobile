import { useQueryClient } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { ContactForm } from '@/components/contact-form';
import { Button, T } from '@/components/ui';
import { createContact, type ContactFields } from '@/lib/contacts';

export default function NewContact() {
  const router = useRouter();
  const qc = useQueryClient();
  const [f, setF] = useState<ContactFields>({ first_name: '', last_name: '', email: '', phone_number: '', phone_number_country_code: 'AU' });
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      const created = await createContact(f);
      qc.invalidateQueries({ queryKey: ['contacts'] });
      router.back();
      if (created?.id) router.push({ pathname: '/contacts/[id]', params: { id: String(created.id) } });
    } catch (e) {
      Alert.alert('Could not create contact', (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: 'New contact' }} />
      <Stack.Toolbar placement="left">
        <Stack.Toolbar.Button icon="xmark" onPress={() => router.back()} />
      </Stack.Toolbar>
      <KeyboardAwareScrollView bottomOffset={24} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
        <ContactForm value={f} onChange={setF} />
        <T size={12} muted style={{ marginHorizontal: 4 }}>
          An email or a phone number is required. Use the phone number for WhatsApp.
        </T>
        <Button label="Create contact" onPress={save} loading={saving} disabled={!f.first_name.trim() || (!f.email.trim() && !f.phone_number.trim())} />
      </KeyboardAwareScrollView>
    </>
  );
}
