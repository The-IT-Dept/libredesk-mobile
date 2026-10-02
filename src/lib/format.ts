import type { Person } from './types';

export function fullName(p?: Person | null) {
  if (!p) return 'Unknown';
  const name = [p.first_name, p.last_name].filter(Boolean).join(' ').trim();
  return name || p.email || p.phone_number || 'Unknown';
}

export function initials(p?: Person | null) {
  const n = fullName(p).replace(/[^\p{L}\p{N} ]/gu, '').trim();
  const parts = n.split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? parts[0]?.[1] ?? '')).toUpperCase() || '?';
}

// "now", "5m", "3h", "2d", then a date.
export function relativeTime(iso?: string | null) {
  if (!iso) return '';
  const t = new Date(iso).getTime();
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export function clockTime(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(Date.now() - 86400000);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

export function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

// Readable plain text from message HTML: keeps paragraphs, line breaks, list items and link targets.
export function htmlToText(html: string) {
  if (!html) return '';
  return html
    .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<li[^>]*>/gi, '\n• ')
    .replace(/<\/(p|div|h[1-6]|tr|blockquote|ul|ol|table)>/gi, '\n')
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, href, text) => {
      const t = text.replace(/<[^>]+>/g, '').trim();
      return t && !href.includes(t) && !href.startsWith('mailto:') ? `${t} (${href})` : t || href;
    })
    .replace(/<[^>]+>/g, '')
    .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e: string) => {
      if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
      return entities[e.toLowerCase()] ?? m;
    })
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function textToHtml(text: string) {
  const esc = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return esc
    .split(/\n{2,}/)
    .map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`)
    .join('');
}

// Email reply bodies quote the whole thread; cut at the first quote marker for the bubble.
export function splitQuoted(text: string): [string, string] {
  const m = text.match(/\n(On .{5,200}wrote:|-{2,} ?Original Message ?-{2,}|From: .+\nSent: |_{10,})/);
  if (!m || m.index === undefined || m.index < 20) return [text, ''];
  return [text.slice(0, m.index).trim(), text.slice(m.index).trim()];
}

// WhatsApp only allows free-form replies within 24 hours of the customer's last message.
export function withinWhatsAppWindow(lastInbound?: string | null) {
  return !!lastInbound && Date.now() - new Date(lastInbound).getTime() < 24 * 3600 * 1000;
}

function span(ms: number) {
  const m = Math.round(Math.abs(ms) / 60000);
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h}h` : `${Math.round(h / 24)}d`;
}

export type SlaBadge = { label: string; overdue: boolean };

// Libredesk's SLA badges: unmet first response, next response and resolution targets, with time left
// or time overdue.
export function slaBadges(c: {
  first_response_deadline_at?: string | null;
  first_reply_at?: string | null;
  next_response_deadline_at?: string | null;
  next_response_met_at?: string | null;
  resolution_deadline_at?: string | null;
  resolved_at?: string | null;
}): SlaBadge[] {
  const now = Date.now();
  const out: SlaBadge[] = [];
  const add = (name: string, deadline?: string | null, met?: string | null) => {
    if (!deadline || met) return;
    const left = new Date(deadline).getTime() - now;
    out.push(left < 0 ? { label: `${name} overdue ${span(left)}`, overdue: true } : { label: `${name} in ${span(left)}`, overdue: false });
  };
  add('First reply', c.first_response_deadline_at, c.first_reply_at);
  add('Next reply', c.next_response_deadline_at, c.next_response_met_at);
  add('Resolve', c.resolution_deadline_at, c.resolved_at);
  return out;
}
