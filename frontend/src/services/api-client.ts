const API_URL = import.meta.env.PUBLIC_API_URL ?? 'http://localhost:3000/api';

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const TOKEN_KEY = 'northstar_access_token';
const USER_KEY = 'northstar_user';

function getToken(): string | null {
  return typeof localStorage === 'undefined'
    ? null
    : localStorage.getItem(TOKEN_KEY);
}

/** Comprueba localmente si el JWT almacenado ya expiró antes de mostrar vistas privadas. */
export function isTokenExpired(token: string | null): boolean {
  if (!token) return true;
  const parts = token.split('.');
  if (parts.length !== 3) return true;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64)) as { exp?: number };
    return typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

let pendingRequests = 0;

function notifyRequestCount(delta: number): void {
  pendingRequests = Math.max(0, pendingRequests + delta);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('ns:request', { detail: { pending: pendingRequests } }),
    );
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Content-Type', 'application/json');
  const token = getToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  notifyRequestCount(1);
  try {
    let response: Response;
    try {
      response = await fetch(`${API_URL}${path}`, { ...options, headers });
    } catch {
      // Error de red: se distingue para poder encolar operaciones offline.
      throw new ApiError('Sin conexión con el servidor.', 0);
    }

    const payload = (await response.json().catch(() => null)) as
      | { message?: string | string[] }
      | null;

    if (!response.ok) {
      if (response.status === 401 && token && typeof window !== 'undefined') {
        clearSession();
        window.location.href = '/login';
      }
      throw new ApiError(
        formatApiMessage(response.status, payload?.message),
        response.status,
      );
    }

    return payload as T;
  } finally {
    notifyRequestCount(-1);
  }
}

export function saveSession(accessToken: string, user: unknown): void {
  localStorage.setItem(TOKEN_KEY, accessToken);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function getSessionUser<T>(): T | null {
  if (typeof localStorage === 'undefined') return null;
  const value = localStorage.getItem(USER_KEY);
  if (!value) return null;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

/** Redirige al login si no hay sesión. Devuelve true si hay sesión válida. */
export function requireSession(): boolean {
  const token = getToken();
  if (!token || isTokenExpired(token) || !getSessionUser()) {
    clearSession();
    window.location.replace('/login?expired=1');
    return false;
  }
  return true;
}

function formatApiMessage(
  status: number,
  rawMessage: string | string[] | undefined,
): string {
  const joined = Array.isArray(rawMessage)
    ? rawMessage.filter(Boolean).join(' · ')
    : rawMessage;
  if (joined && joined.trim()) return joined.trim();
  if (status === 401) return 'Tu sesión expiró o las credenciales no son válidas.';
  if (status === 403) return 'No tienes permiso para realizar esta operación.';
  if (status === 404) return 'No encontramos el registro solicitado.';
  if (status === 409) return 'Ya existe un registro con esos datos.';
  if (status >= 500) return 'Tuvimos un problema en el servidor. Inténtalo nuevamente en unos segundos.';
  return 'No se pudo completar la solicitud. Revisa los datos e intenta otra vez.';
}

export function isNetworkError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 0;
}
