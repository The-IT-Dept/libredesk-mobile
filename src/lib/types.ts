export type Agent = {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  avatar_url?: string | null;
  availability_status: string;
  roles: string[];
  permissions: string[];
  teams: { id: number; name: string; emoji?: string | null }[];
};

export type Person = {
  id?: number;
  first_name: string;
  last_name?: string | null;
  email?: string | null;
  avatar_url?: string | null;
  type?: string;
  phone_number?: string | null;
};

export type ConversationListItem = {
  uuid: string;
  reference_number: string;
  subject: string;
  last_message: string;
  last_message_at: string;
  last_message_sender: string;
  contact: Person;
  inbox_name: string;
  inbox_channel: 'email' | 'whatsapp' | 'livechat' | string;
  status: string;
  priority: string | null;
  assigned_user_id: number | null;
  assigned_team_id: number | null;
  unread_message_count: number;
  next_sla_deadline_at: string | null;
  first_response_deadline_at?: string | null;
  resolution_deadline_at?: string | null;
  next_response_deadline_at?: string | null;
  first_reply_at?: string | null;
  resolved_at?: string | null;
  next_response_met_at?: string | null;
  waiting_since?: string | null;
};

export type Conversation = ConversationListItem & {
  id: number;
  status_category: 'open' | 'waiting' | 'resolved';
  inbox_id: number;
  inbox_mail?: string;
  inbox_reply_to?: string;
  tags: string[] | null;
  snoozed_until: string | null;
  contact_last_inbound_at: string | null;
  contact: Person & {
    channel_identities?: { channel: string; identifier: string }[];
    custom_attributes?: Record<string, unknown> | null;
    phone_number_country_code?: string | null;
  };
  custom_attributes?: Record<string, unknown> | null;
  previous_conversations?: { uuid: string; subject: string; last_message: string; last_message_at: string }[] | null;
};

export type Attachment = {
  uuid: string;
  name: string;
  content_type: string;
  size: number;
  disposition: string;
  url: string;
  thumbnail_url?: string;
};

export type Message = {
  id: number;
  uuid: string;
  created_at: string;
  type: 'incoming' | 'outgoing' | 'activity';
  status: 'received' | 'pending' | 'sent' | 'failed';
  sender_type: 'contact' | 'agent';
  private: boolean;
  content: string;
  text_content: string;
  content_type: string;
  meta: Record<string, any> | null;
  attachments: Attachment[] | null;
  author: Person;
};

export type Named = { id: number; name: string; emoji?: string | null; category?: string };
