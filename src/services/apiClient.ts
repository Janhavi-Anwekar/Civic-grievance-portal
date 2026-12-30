const rawBaseUrl =
  (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost';

export const API_BASE_URL = rawBaseUrl.replace(/\/$/, '');

let inMemoryCsrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  inMemoryCsrfToken = token;
}

export function getCsrfToken(): string | null {
  return inMemoryCsrfToken;
}

export class ApiError extends Error {
  status?: number;
  isNetworkError: boolean;
  validationMessages: string[];

  constructor(
    message: string,
    options?: {
      status?: number;
      isNetworkError?: boolean;
      validationMessages?: string[];
    }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = options?.status;
    this.isNetworkError = options?.isNetworkError ?? false;
    this.validationMessages = options?.validationMessages ?? [];
  }
}

interface FastApiValidationDetail {
  loc?: Array<string | number>;
  msg?: string;
}

export function parseFastApiErrors(detail: unknown): string[] {
  if (typeof detail === 'string') return [detail];
  if (!Array.isArray(detail)) return [];
  return detail
    .map((item) => {
      const entry = item as FastApiValidationDetail;
      const fieldPath = Array.isArray(entry.loc)
        ? entry.loc.filter((part) => part !== 'body').join('.')
        : '';
      if (fieldPath && entry.msg) return `${fieldPath}: ${entry.msg}`;
      return entry.msg ?? '';
    })
    .filter(Boolean);
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers(options.headers);
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS' && inMemoryCsrfToken) {
    headers.set('X-CSRF-Token', inMemoryCsrfToken);
  }

  const requestSession = inMemoryCsrfToken;
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      method,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new ApiError('Network error while contacting backend API.', {
      isNetworkError: true,
    });
  }

  if (!response.ok) {
    // Ignore stale responses after sign-in and ordinary failed authentication attempts.
    if (response.status === 401 && requestSession && requestSession === inMemoryCsrfToken &&
        /^\/api\/(admin|officer|staff)\//.test(path) &&
        !/^\/api\/staff\/(login|enroll)(?:[/?]|$)/.test(path)) {
      window.dispatchEvent(new Event('civicresolve:staff-session-ended'));
    }
    let messages: string[] = [];
    try {
      const body = (await response.json()) as { detail?: unknown };
      messages = parseFastApiErrors(body?.detail);
    } catch {
      // Non-JSON response (e.g., 502 from Nginx)
    }

    if (
      response.status === 502 ||
      response.status === 504 ||
      (response.status === 503 && messages.length === 0)
    ) {
      throw new ApiError(`Backend service unavailable (HTTP ${response.status}).`, {
        status: response.status,
        isNetworkError: true,
      });
    }

    throw new ApiError(
      messages.join(' | ') || `Request failed with HTTP ${response.status}.`,
      {
        status: response.status,
        isNetworkError: false,
        validationMessages: messages,
      }
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}
