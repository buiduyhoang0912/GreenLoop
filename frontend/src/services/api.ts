const API_BASE = import.meta.env.VITE_API_BASE_URL || "/api/v1";

export function getAccessToken(): string | null {
  return localStorage.getItem("greenloop_access_token");
}

export function setTokens(accessToken: string, refreshToken: string): void {
  localStorage.setItem("greenloop_access_token", accessToken);
  localStorage.setItem("greenloop_refresh_token", refreshToken);
}

export function clearTokens(): void {
  localStorage.removeItem("greenloop_access_token");
  localStorage.removeItem("greenloop_refresh_token");
}

export function getWsUrl(path: string): string {
  const token = getAccessToken() || "";
  const baseWs = import.meta.env.VITE_WS_BASE_URL;
  if (baseWs) {
    return `${baseWs}${path}?token=${encodeURIComponent(token)}`;
  }
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/api/v1${path}?token=${encodeURIComponent(token)}`;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  isFormData: boolean = false
): Promise<T> {
  const headers: Record<string, string> = {};
  if (!isFormData) {
    headers["Content-Type"] = "application/json";
  }
  const token = getAccessToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...headers,
      ...(options.headers as Record<string, string> | undefined),
    },
  });

  const body = await res.json().catch(() => ({
    success: false,
    message: `HTTP ${res.status}`,
    errors: [],
  }));

  if (!res.ok || body.success === false) {
    throw new Error(body.message || `Request failed (${res.status})`);
  }

  return body.data as T;
}
