export class ApiRequestError extends Error {
  public readonly status: number;
  public readonly fieldErrors?: Record<string, string>;

  constructor(message: string, status = 400, fieldErrors?: Record<string, string>) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

const TOKEN_STORAGE_KEYS = ['kashaneh_auth_session_v3', 'kashaneh_auth_session_v1'] as const;

export function getApiBaseUrl(): string {
  return (
    (import.meta.env?.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? ''
  );
}

export function isRemoteBackendConfigured(): boolean {
  const sameOriginFlag =
    (import.meta.env?.VITE_REMOTE_API_ENABLED as string | undefined)?.toLowerCase() === 'true';
  return Boolean(getApiBaseUrl()) || sameOriginFlag;
}

export function getStoredAccessToken(): string | null {
  try {
    for (const key of TOKEN_STORAGE_KEYS) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as { access?: string };
      if (parsed.access) return parsed.access;
    }
    return null;
  } catch {
    return null;
  }
}

export function getOrCreateGuestViewerId(): string {
  const storageKey = 'kashaneh_guest_viewer_v1';
  try {
    const existing = localStorage.getItem(storageKey);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `gst${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(storageKey, generated);
    return generated;
  } catch {
    return 'guest_session_fallback';
  }
}

export async function drfFetch<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const baseUrl = getApiBaseUrl();
  if (!isRemoteBackendConfigured()) {
    throw new ApiRequestError('آدرس سرور بک اند تنظیم نشده است.', 503);
  }

  const token = getStoredAccessToken();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  } else if (!token && !headers.has('X-Kashaneh-Viewer-Id')) {
    headers.set('X-Kashaneh-Viewer-Id', getOrCreateGuestViewerId());
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(`${baseUrl}${endpoint}`, {
      ...options,
      headers,
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const payload = isJson ? await response.json() : null;

    if (!response.ok) {
      let message = 'خطا در ارتباط با سرور رخ داد.';
      const fieldErrors: Record<string, string> = {};

      if (payload && typeof payload === 'object') {
        if (typeof payload.detail === 'string') {
          message = payload.detail;
        } else if (Array.isArray(payload.non_field_errors) && payload.non_field_errors[0]) {
          message = String(payload.non_field_errors[0]);
        } else if (payload.error && typeof payload.error === 'object' && typeof payload.error.message === 'string') {
          message = payload.error.message;
        }
        const rawNested =
          (payload.fieldErrors && typeof payload.fieldErrors === 'object' ? payload.fieldErrors : null) ||
          (payload.field_errors && typeof payload.field_errors === 'object' ? payload.field_errors : null) ||
          (payload.error && typeof payload.error === 'object' && payload.error.field_errors && typeof payload.error.field_errors === 'object'
            ? payload.error.field_errors
            : null);
        if (rawNested) {
          for (const [fk, fv] of Object.entries(rawNested as Record<string, unknown>)) {
            if (fv !== undefined && fv !== null && String(fv).trim()) {
              fieldErrors[fk] = Array.isArray(fv) ? String(fv[0]) : String(fv);
            }
          }
        }
        for (const [key, val] of Object.entries(payload)) {
          if (
            key !== 'detail' &&
            key !== 'non_field_errors' &&
            key !== 'fieldErrors' &&
            key !== 'field_errors' &&
            key !== 'error'
          ) {
            fieldErrors[key] = Array.isArray(val) ? String(val[0]) : String(val);
          }
        }
      }
      throw new ApiRequestError(message, response.status, fieldErrors);
    }

    return payload as T;
  } catch (error) {
    if (error instanceof ApiRequestError) {
      throw error;
    }
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiRequestError('زمان پاسخگویی سرور به پایان رسید. لطفا دوباره تلاش کنید.', 408);
    }
    throw new ApiRequestError('امکان برقراری ارتباط با سرور وجود ندارد.', 503);
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export function getStoredUserScope(): string | null {
  try {
    for (const key of TOKEN_STORAGE_KEYS) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as { user?: { id?: string; phone?: string; username?: string } };
      if (parsed.user?.id) return String(parsed.user.id);
      if (parsed.user?.phone) return String(parsed.user.phone);
      if (parsed.user?.username) return String(parsed.user.username);
    }
    return null;
  } catch {
    return null;
  }
}

export async function sameOriginFetch<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const baseUrl = isRemoteBackendConfigured() ? getApiBaseUrl() : '';
  const token = getStoredAccessToken();
  const scopeUser = getStoredUserScope();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (scopeUser && !headers.has('X-Kashaneh-User')) {
    headers.set('X-Kashaneh-User', scopeUser);
  } else if (!token && !headers.has('X-Kashaneh-Viewer-Id')) {
    headers.set('X-Kashaneh-Viewer-Id', getOrCreateGuestViewerId());
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 30000);

  try {
    const response = await fetch(`${baseUrl}${endpoint}`, {
      ...options,
      headers,
      signal: controller.signal,
    });
    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const payload = isJson ? await response.json() : null;

    if (!response.ok) {
      let message = 'خطا در ارتباط با سرور رخ داد.';
      const fieldErrors: Record<string, string> = {};
      if (payload && typeof payload === 'object') {
        if (typeof payload.detail === 'string') {
          message = payload.detail;
        } else if (typeof payload.error === 'string') {
          message = payload.error;
        } else if (Array.isArray(payload.non_field_errors) && payload.non_field_errors[0]) {
          message = String(payload.non_field_errors[0]);
        } else if (payload.error && typeof payload.error === 'object' && typeof payload.error.message === 'string') {
          message = payload.error.message;
        }
        const rawNested =
          (payload.fieldErrors && typeof payload.fieldErrors === 'object' ? payload.fieldErrors : null) ||
          (payload.field_errors && typeof payload.field_errors === 'object' ? payload.field_errors : null) ||
          (payload.error && typeof payload.error === 'object' && payload.error.field_errors && typeof payload.error.field_errors === 'object'
            ? payload.error.field_errors
            : null);
        if (rawNested) {
          for (const [fk, fv] of Object.entries(rawNested as Record<string, unknown>)) {
            if (fv !== undefined && fv !== null && String(fv).trim()) {
              fieldErrors[fk] = Array.isArray(fv) ? String(fv[0]) : String(fv);
            }
          }
        }
        for (const [key, val] of Object.entries(payload)) {
          if (
            key !== 'detail' &&
            key !== 'non_field_errors' &&
            key !== 'error' &&
            key !== 'fieldErrors' &&
            key !== 'field_errors'
          ) {
            fieldErrors[key] = Array.isArray(val) ? String(val[0]) : String(val);
          }
        }
      }
      throw new ApiRequestError(message, response.status, fieldErrors);
    }

    return payload as T;
  } catch (error) {
    if (error instanceof ApiRequestError) throw error;
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiRequestError('زمان پاسخگویی سرور به پایان رسید. لطفا دوباره تلاش کنید.', 408);
    }
    throw new ApiRequestError('امکان برقراری ارتباط با سرور وجود ندارد.', 503);
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export function uploadFormDataWithProgress<T>(
  endpoint: string,
  formData: FormData,
  onProgress?: (percent: number) => void
): Promise<T> {
  const baseUrl = isRemoteBackendConfigured() ? getApiBaseUrl() : '';
  const token = getStoredAccessToken();
  const scopeUser = getStoredUserScope();

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${baseUrl}${endpoint}`);
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }
    if (scopeUser) {
      xhr.setRequestHeader('X-Kashaneh-User', scopeUser);
    }
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };
    xhr.onload = () => {
      try {
        const parsed = xhr.responseText ? JSON.parse(xhr.responseText) : {};
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed as T);
        } else {
          const msg =
            (parsed && typeof parsed.detail === 'string' && parsed.detail) ||
            (parsed && typeof parsed.error === 'string' && parsed.error) ||
            'خطا در آپلود فایل رخ داد.';
          reject(new ApiRequestError(msg, xhr.status));
        }
      } catch {
        reject(new ApiRequestError('پاسخ نامعتبر از سرور هنگام آپلود فایل.', xhr.status || 500));
      }
    };
    xhr.onerror = () => {
      reject(new ApiRequestError('خطای شبکه هنگام ارسال فایل به سرور.', 503));
    };
    xhr.send(formData);
  });
}
