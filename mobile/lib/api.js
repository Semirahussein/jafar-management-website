// Absolute base URL, since there's no same-origin rewrite proxy like the website has.
// Override for local dev against a dev machine's backend via EXPO_PUBLIC_API_BASE_URL
// (Expo's client-readable env convention) in mobile/.env.local.
export const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? "https://api.jaiferutoyar.com";

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

const unauthorizedListeners = new Set();

/** Subscribes to 401 responses (e.g. an expired token). Returns an unsubscribe function. */
export function onUnauthorized(listener) {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

export async function apiRequest(path, { method = "GET", body, token, headers } = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: {
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const message = data?.message || data?.detail || data?.error || `Request failed (${response.status})`;
    if (response.status === 401) {
      unauthorizedListeners.forEach((listener) => listener());
    }
    throw new ApiError(message, response.status, data);
  }
  if (response.status === 204) return null;
  return response.json();
}
