import { api } from './api';

export type Pref = { notification_type: string; channel: 'in_app' | 'email' | 'push'; enabled: boolean };

export const PREF_LABELS: Record<string, { title: string; hint?: string }> = {
  assignment: { title: 'Assigned to me' },
  new_reply: { title: 'Replies on my conversations', hint: 'A customer replies to a conversation assigned to you' },
  new_reply_participating: { title: "Replies where I've replied", hint: "Conversations you've replied in, even if not yours" },
  mention: { title: 'Mentions', hint: 'A teammate @mentions you in a private note' },
  conversation_reopened: { title: 'Reopened', hint: 'A resolved conversation of yours is reopened' },
  automation: { title: 'Automation alerts' },
  sla_first_response_warning: { title: 'First response due soon' },
  sla_first_response_breach: { title: 'First response overdue' },
  sla_next_response_warning: { title: 'Next response due soon' },
  sla_next_response_breach: { title: 'Next response overdue' },
  sla_resolution_warning: { title: 'Resolution due soon' },
  sla_resolution_breach: { title: 'Resolution overdue' },
};

export const getPrefs = () => api<Pref[]>('/api/v1/notifications/preferences');
export const setPrefs = (prefs: Pref[]) => api('/api/v1/notifications/preferences', { method: 'PUT', body: prefs });

// What a phone should get by default: replies are opt-in on the server, so switch them on.
export const enableMobileDefaults = () =>
  setPrefs(
    ['new_reply', 'new_reply_participating'].flatMap((t) =>
      (['in_app', 'push'] as const).map((channel) => ({ notification_type: t, channel, enabled: true })),
    ),
  );
