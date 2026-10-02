import { api } from './api';

export type ContactRecord = {
  id: number;
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone_number: string | null;
  phone_number_country_code: string | null;
  avatar_url?: string | null;
  created_at?: string;
  custom_attributes?: Record<string, unknown> | null;
  enabled?: boolean;
};

export type ContactFields = { first_name: string; last_name: string; email: string; phone_number: string; phone_number_country_code: string };

// Contacts are created and updated with a multipart form, like the web app's contact page.
export function contactForm(f: ContactFields) {
  const form = new FormData();
  form.append('first_name', f.first_name.trim());
  form.append('last_name', f.last_name.trim());
  form.append('email', f.email.trim());
  form.append('phone_number', f.phone_number.trim());
  form.append('phone_number_country_code', f.phone_number_country_code.trim().toUpperCase());
  return form;
}

export const createContact = (f: ContactFields) => api<ContactRecord>('/api/v1/contacts', { method: 'POST', body: contactForm(f) });
export const updateContact = (id: number, f: ContactFields) => api<ContactRecord>(`/api/v1/contacts/${id}`, { method: 'PUT', body: contactForm(f) });
