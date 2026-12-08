import { getGoogleAccessToken } from './firebase.ts';

let activeBearerToken: string | null = null;

export function setApiBearerToken(token: string | null) {
  activeBearerToken = token;
}

export function getApiBearerToken(): string | null {
  return activeBearerToken;
}

export function buildAuthenticatedFileUrl(storageUrl: string, download = false): string {
  if (!storageUrl) return '';
  const sep = storageUrl.includes('?') ? '&' : '?';
  const dl = download ? '&download=1' : '';
  return `${storageUrl}${sep}token=${encodeURIComponent(activeBearerToken || '')}${dl}`;
}

export async function apiRequest<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (activeBearerToken) {
    headers.Authorization = `Bearer ${activeBearerToken}`;
  }
  const googleToken = getGoogleAccessToken();
  if (googleToken && path.startsWith('/api/drive')) {
    headers['X-Google-Access-Token'] = googleToken;
  }

  const resp = await fetch(path, {
    ...options,
    headers,
  });
  const text = await resp.text();
  let data: Record<string, unknown> = {};
  try {
    data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    data = { error: text };
  }
  if (!resp.ok) {
    const err = new Error(
      typeof data.error === 'string' ? data.error : `Request failed (${resp.status})`
    ) as Error & { code?: string; status?: number; needsClaim?: boolean };
    err.code = typeof data.code === 'string' ? data.code : undefined;
    err.needsClaim = Boolean(data.needsClaim);
    err.status = resp.status;
    throw err;
  }
  return data as T;
}
