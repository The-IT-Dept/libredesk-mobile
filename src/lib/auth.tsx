import { useQueryClient } from '@tanstack/react-query';
import * as Device from 'expo-device';
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { api, setSession, setUnauthorizedHandler } from './api';
import { registerForPush, unregisterPush } from './push';
import { realtime } from './realtime';
import type { Agent } from './types';

const STORE_KEY = 'libredesk.session';

type AuthState = {
  ready: boolean;
  user: Agent | null;
  server: string | null;
  login: (server: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<Agent | null>(null);
  const [server, setServer] = useState<string | null>(null);

  const clear = useCallback(async () => {
    realtime.stop();
    setSession(null);
    await SecureStore.deleteItemAsync(STORE_KEY);
    setUser(null);
    qc.clear();
  }, [qc]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clear();
    });
    (async () => {
      try {
        const saved = await SecureStore.getItemAsync(STORE_KEY);
        if (saved) {
          const s = JSON.parse(saved);
          setSession(s);
          setServer(s.server);
          const me = await api<Agent>('/api/v1/agents/me');
          setUser(me);
          realtime.start();
          registerForPush().catch(() => {});
        }
      } catch {
        // Offline or token revoked: an expired token is cleared by the 401 handler.
      } finally {
        setReady(true);
      }
    })();
  }, [clear]);

  const login = useCallback(async (srv: string, email: string, password: string) => {
    const base = srv.trim().replace(/\/+$/, '').replace(/^(?!https?:\/\/)/, 'https://');
    const res = await api<{ token: string; user: Agent }>('/api/v1/mobile/login', {
      method: 'POST',
      server: base,
      auth: false,
      body: {
        email: email.trim(),
        password,
        device_name: Device.deviceName ?? Device.modelName ?? 'Mobile',
        platform: Platform.OS,
      },
    });
    const s = { server: base, token: res.token };
    setSession(s);
    await SecureStore.setItemAsync(STORE_KEY, JSON.stringify(s));
    setServer(base);
    setUser(await api<Agent>('/api/v1/agents/me'));
    realtime.start();
    registerForPush().catch(() => {});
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

  const refreshUser = useCallback(async () => {
    setUser(await api<Agent>('/api/v1/agents/me'));
  }, []);

  return (
    <AuthContext.Provider value={{ ready, user, server, login, logout, refreshUser }}>{children}</AuthContext.Provider>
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
