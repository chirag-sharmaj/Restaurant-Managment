export const isElectronFile = typeof window !== 'undefined' && window.location.protocol === 'file:';

export const API_BASE =
  import.meta.env.VITE_API_URL || (isElectronFile ? 'http://localhost:4000' : '');

export const WS_BASE =
  import.meta.env.VITE_WS_URL || (isElectronFile ? 'http://localhost:4000' : window.location.origin);

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit & {
    staffToken?: string | null;
    sessionToken?: string | null;
    idempotencyKey?: string;
  } = {},
): Promise<T> {
  const { staffToken, sessionToken, idempotencyKey, headers, ...rest } = options;

  const mergedHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(headers as Record<string, string>),
  };

  if (staffToken) mergedHeaders['Authorization'] = `Bearer ${staffToken}`;
  if (sessionToken) mergedHeaders['x-session-token'] = sessionToken;
  if (idempotencyKey) mergedHeaders['Idempotency-Key'] = idempotencyKey;

  const res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers: mergedHeaders,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const errObj = typeof data === 'object' && data !== null ? data : { error: String(data) };
    throw new ApiError(errObj.error || 'Request failed', res.status, errObj.code);
  }

  return data as T;
}
