// Live updates over Libredesk's agent websocket (/ws). The server pushes new_message and
// new_conversation to every agent who can see the conversation; conversation_update and
// message_update only for subscribed conversations. Events invalidate React Query caches.
import type { QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';

import { getSession } from './api';

export type AgentTyping = { userId: number; isTyping: boolean; isPrivate: boolean };
type TypingListener = (t: AgentTyping) => void;

class Realtime {
  private ws: WebSocket | null = null;
  private qc: QueryClient | null = null;
  private ping: ReturnType<typeof setInterval> | null = null;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private attempts = 0;
  private running = false;
  private subscribed: string | null = null;
  private listTimer: ReturnType<typeof setTimeout> | null = null;
  private typingListeners = new Map<string, Set<TypingListener>>();

  constructor() {
    AppState.addEventListener('change', (s) => {
      if (!this.running) return;
      if (s === 'active') this.connect();
      else this.disconnect();
    });
  }

  attach(qc: QueryClient) {
    this.qc = qc;
  }

  start() {
    this.running = true;
    this.connect();
  }

  stop() {
    this.running = false;
    this.disconnect();
  }

  subscribe(uuid: string | null) {
    this.subscribed = uuid;
    if (uuid) this.send({ type: 'conversation_subscribe', data: { conversation_uuid: uuid } });
  }

  // Other agents typing in a conversation (our fork's agent_typing event).
  onAgentTyping(uuid: string, fn: TypingListener) {
    const set = this.typingListeners.get(uuid) ?? new Set();
    set.add(fn);
    this.typingListeners.set(uuid, set);
    return () => {
      set.delete(fn);
    };
  }

  sendTyping(uuid: string, isTyping: boolean, isPrivate: boolean) {
    this.send({ type: 'typing', data: { conversation_uuid: uuid, is_typing: isTyping, is_private_message: isPrivate } });
  }

  private send(msg: unknown) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  private connect() {
    const s = getSession();
    if (!s || this.ws) return;
    const url = s.server.replace(/^http/, 'ws') + '/ws';
    // React Native's WebSocket accepts headers; /ws checks the bearer token and that Origin matches.
    const WS = WebSocket as any;
    const ws: WebSocket = new WS(url, null, { headers: { Authorization: `Bearer ${s.token}`, Origin: s.server } });
    this.ws = ws;
    ws.onopen = () => {
      this.attempts = 0;
      this.ping = setInterval(() => ws.readyState === WebSocket.OPEN && ws.send('ping'), 25000);
      if (this.subscribed) this.subscribe(this.subscribed);
      this.refreshLists();
    };
    ws.onmessage = (e) => this.handle(String(e.data));
    ws.onclose = () => {
      this.cleanup();
      if (this.running && AppState.currentState === 'active') {
        const delay = Math.min(30000, 1000 * 2 ** this.attempts++);
        this.retry = setTimeout(() => this.connect(), delay);
      }
    };
    ws.onerror = () => ws.close();
  }

  private disconnect() {
    const ws = this.ws;
    this.cleanup();
    ws?.close();
  }

  private cleanup() {
    if (this.ping) clearInterval(this.ping);
    if (this.retry) clearTimeout(this.retry);
    this.ping = this.retry = null;
    this.ws = null;
  }

  private refreshLists() {
    if (this.listTimer) clearTimeout(this.listTimer);
    this.listTimer = setTimeout(() => {
      this.qc?.invalidateQueries({ queryKey: ['lists'] });
      this.qc?.invalidateQueries({ queryKey: ['counts'] });
    }, 400);
  }

  private handle(raw: string) {
    if (raw === 'pong' || !this.qc) return;
    let msg: { type: string; data: any };
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    const d = msg.data ?? {};
    switch (msg.type) {
      case 'new_message':
        this.qc.invalidateQueries({ queryKey: ['messages', d.conversation_uuid] });
        this.qc.invalidateQueries({ queryKey: ['conversation', d.conversation_uuid] });
        this.refreshLists();
        break;
      case 'new_conversation':
        this.refreshLists();
        break;
      case 'conversation_update':
        this.qc.invalidateQueries({ queryKey: ['conversation', d.uuid] });
        this.refreshLists();
        break;
      case 'agent_typing':
        this.typingListeners.get(d.conversation_uuid)?.forEach((fn) => fn({ userId: d.user_id, isTyping: !!d.is_typing, isPrivate: !!d.is_private_message }));
        break;
      case 'message_update':
        this.qc.invalidateQueries({ queryKey: ['messages', d.conversation_uuid] });
        break;
    }
  }
}

export const realtime = new Realtime();
