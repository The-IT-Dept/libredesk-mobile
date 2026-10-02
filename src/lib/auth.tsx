import { useQueryClient } from '@tanstack/react-query';
import * as Device from 'expo-device';
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { api, setSession, setUnauthorizedHandler } from './api';
import { registerIfAllowed, unregisterPush } from './push';
import { realtime } from './realtime';
import type { Agent } from './types';

const SESSION_KEY = 'libredesk.session';
// The last server signed in to, kept after sign-out so onboarding can skip straight to sign-in.
const SERVER_KEY = 'libredesk.server';

export type ServerInfo = { url: string; siteName: string; logoUrl?: string; localLogin: boolean };

type AuthState = {
  ready: boolean;
  user: Agent | null;
  server: string | null;
  savedServer: ServerInfo | null;
  login: (server: ServerInfo, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  adoptSession: (server: string, token: string) => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function normaliseServer(input: string) {
  return input.trim().replace(/\/+$/, '').replace(/^(?!https?:\/\/)/, 'https://');
}

// Checks a URL is a Libredesk with our mobile endpoints, and returns its name.
export async function probeServer(input: string): Promise<ServerInfo> {
  const url = normaliseServer(input);
  let cfg: Record<string, any>;
  try {
    cfg = await api('/api/v1/config', { server: url, auth: false });
  } catch {
    throw new Error("Couldn't reach a Libredesk server at that address.");
  }
  if (!cfg || !('app.site_name' in cfg)) throw new Error("That doesn't look like a Libredesk server.");
  // Our fork answers POST /api/v1/mobile/login with 400 for an empty body; stock Libredesk has no route.
  const probe = await fetch(url + '/api/v1/mobile/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).catch(() => null);
  if (!probe || probe.status === 404 || probe.status === 405) {
    throw new Error("This Libredesk doesn't support the mobile app yet (it needs The IT Dept's build).");
  }
  return { url, siteName: cfg['app.site_name'] || 'Libredesk', logoUrl: cfg['app.logo_url'] || undefined, localLogin: cfg['auth.local_login_enabled'] !== false };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<Agent | null>(null);
  const [server, setServer] = useState<string | null>(null);
  const [savedServer, setSavedServer] = useState<ServerInfo | null>(null);

  const clear = useCallback(async () => {
    realtime.stop();
    setSession(null);
    await SecureStore.deleteItemAsync(SESSION_KEY);
    setUser(null);
    qc.clear();
  }, [qc]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clear();
    });
    (async () => {
      try {
        const srv = await SecureStore.getItemAsync(SERVER_KEY);
        if (srv) setSavedServer(JSON.parse(srv));
        const saved = await SecureStore.getItemAsync(SESSION_KEY);
        if (saved) {
          const s = JSON.parse(saved);
          setSession(s);
          setServer(s.server);
          const me = await api<Agent>('/api/v1/agents/me');
          setUser(me);
          realtime.start();
          registerIfAllowed().catch(() => {});
        }
      } catch {
        // Offline or token revoked: an expired token is cleared by the 401 handler.
      } finally {
        setReady(true);
      }
    })();
  }, [clear]);

  const login = useCallback(async (srv: ServerInfo, email: string, password: string) => {
    const res = await api<{ token: string; user: Agent }>('/api/v1/mobile/login', {
      method: 'POST',
      server: srv.url,
      auth: false,
      body: {
        email: email.trim(),
        password,
        device_name: Device.deviceName ?? Device.modelName ?? 'Mobile',
        platform: Platform.OS,
      },
    });
    const s = { server: srv.url, token: res.token };
    setSession(s);
    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(s));
    await SecureStore.setItemAsync(SERVER_KEY, JSON.stringify(srv));
    setSavedServer(srv);
    setServer(srv.url);
    setUser(await api<Agent>('/api/v1/agents/me'));
    realtime.start();
    // If notifications were already allowed (e.g. signing back in), register straight away;
    // otherwise the notifications onboarding screen asks.
    registerIfAllowed().catch(() => {});
  }, []);

  const logout = useCallback(async () => {
    try {
      await unregisterPush();
      await api('/api/v1/mobile/logout', { method: 'POST' });
    } catch {
      // Sign out locally regardless.
    }
    await clear();
  }, [clear]);

  // Development only (the simulator): sign in with an existing device token from a deep link.
  const adoptSession = useCallback(async (srv: string, token: string) => {
    const s = { server: srv, token };
    setSession(s);
    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(s));
    setServer(srv);
    setUser(await api<Agent>('/api/v1/agents/me'));
    realtime.start();
  }, []);

  const refreshUser = useCallback(async () => {
    setUser(await api<Agent>('/api/v1/agents/me'));
  }, []);

  return (
    <AuthContext.Provider value={{ ready, user, server, savedServer, login, logout, refreshUser, adoptSession }}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}

export function can(user: Agent | null, permission: string) {
  return !!user?.permissions?.includes(permission);
}
