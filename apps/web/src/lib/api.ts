import type { ApiError, AuthResponse } from '@labelflow/shared';
import { useAuth } from '@/stores/auth';

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

let refreshing: Promise<boolean> | null = null;

export const refreshSession = (): Promise<boolean> => {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })
    .then(async (res) => {
      if (!res.ok) return false;
      useAuth.getState().setSession((await res.json()) as AuthResponse);
      return true;
    })
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
};

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  form?: FormData;
  query?: Record<string, string | number | boolean | undefined | null>;
  raw?: boolean;
}

const buildUrl = (path: string, query?: Options['query']) => {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  const s = qs.toString();
  return `/api${path}${s ? `?${s}` : ''}`;
};

const send = (path: string, opts: Options) => {
  const { accessToken, orgId } = useAuth.getState();
  const headers: Record<string, string> = {};
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (orgId) headers['X-Organization-Id'] = orgId;
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  return fetch(buildUrl(path, opts.query), {
    method: opts.method ?? 'GET',
    headers,
    credentials: 'include',
    body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
  });
};

export async function request<T>(path: string, opts: Options = {}): Promise<T> {
  let res = await send(path, opts);
  if (res.status === 401 && !path.startsWith('/auth/')) {
    if (await refreshSession()) res = await send(path, opts);
    else useAuth.getState().clear();
  }
  if (!res.ok) {
    let body: Partial<ApiError> | null = null;
    try {
      body = (await res.json()) as Partial<ApiError>;
    } catch {
      body = null;
    }
    const err = body?.error;
    throw new HttpError(res.status, err?.code ?? 'HTTP_ERROR', err?.message ?? res.statusText, err ? err.details : body);
  }
  if (opts.raw) return res as unknown as T;
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string, query?: Options['query']) => request<T>(path, { query }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body: body ?? {} }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),
  delete: <T = void>(path: string) => request<T>(path, { method: 'DELETE' }),
  upload: <T>(path: string, form: FormData) => request<T>(path, { method: 'POST', form }),
  blob: async (path: string): Promise<Blob> => (await request<Response>(path, { raw: true })).blob(),
};

export const errorMessage = (e: unknown): string => {
  if (e instanceof HttpError) {
    const d = e.details as { fieldErrors?: Record<string, string[]>; formErrors?: string[] } | undefined;
    const first = d?.fieldErrors ? Object.entries(d.fieldErrors).find(([, v]) => v?.length) : undefined;
    if (first) return `${first[0]}: ${first[1]?.[0]}`;
    if (d?.formErrors?.length) return d.formErrors[0] ?? e.message;
    return e.message;
  }
  return e instanceof Error ? e.message : 'Something went wrong';
};
