// Libredesk REST client. The app signs in with POST /api/v1/mobile/login (our fork), which returns a
// per-device token sent as "Authorization: Bearer ldm_...". Responses are {status, data}.

export const DEFAULT_SERVER = 'https://support.theitdept.au';

type Session = { server: string; token: string };

let session: Session | null = null;
let onUnauthorized: (() => void) | null = null;

export function setSession(s: Session | null) {
  session = s;
}

export function getSession() {
  return session;
}

export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type Options = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | undefined>;
  // Return the whole JSON body instead of `data` (for the few endpoints without an envelope).
  raw?: boolean;
  server?: string;
  auth?: boolean;
};

export async function api<T = any>(path: string, opts: Options = {}): Promise<T> {
  const server = opts.server ?? session?.server ?? DEFAULT_SERVER;
  const qs = opts.query
    ? '?' +
      Object.entries(opts.query)
        .filter(([, v]) => v !== undefined && v !== '')
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join('&')
    : '';
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.auth !== false && session) headers.Authorization = `Bearer ${session.token}`;
  let body: any;
  if (opts.body instanceof FormData) {
    body = opts.body;
  } else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }
  const res = await fetch(server + path + qs, { method: opts.method ?? 'GET', headers, body });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // non-JSON (e.g. a proxy error page)
  }
  if (res.status === 401 && opts.auth !== false) {
    onUnauthorized?.();
  }
  if (!res.ok) {
    throw new ApiError(json?.message ?? `Request failed (${res.status})`, res.status);
  }
  return opts.raw ? json : json?.data;
}

export type Page<T> = { results: T[]; total: number; per_page: number; total_pages: number; page: number };

// Absolute URL for avatars and uploads, which the API may return as relative paths.
export function absoluteUrl(url?: string | null) {
  if (!url) return undefined;
  if (/^https?:\/\//.test(url)) return url;
  return (session?.server ?? DEFAULT_SERVER) + (url.startsWith('/') ? url : '/' + url);
}
