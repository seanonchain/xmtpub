const envBaseUrl = import.meta.env.VITE_SERVER_URL?.trim();

function sanitizeBaseUrl(url: string | undefined) {
  if (!url) return "";
  try {
    const normalized = new URL(url);
    return normalized.origin + normalized.pathname.replace(/\/$/, "");
  } catch {
    return url.replace(/\/$/, "");
  }
}

function resolveBaseUrl(): string {
  const fromEnv = sanitizeBaseUrl(envBaseUrl);
  if (fromEnv) return fromEnv;
  if (typeof window !== "undefined" && window.location?.origin) {
    return window.location.origin;
  }
  return "";
}

const baseUrl = resolveBaseUrl();

function normalizePath(path: string) {
  if (!path) return "/";
  if (/^https?:\/\//i.test(path)) return path;
  return path.startsWith("/") ? path : `/${path}`;
}

export function resolveApiUrl(path: string): string {
  const normalizedPath = normalizePath(path);
  if (/^https?:\/\//i.test(normalizedPath)) return normalizedPath;
  if (!baseUrl) return normalizedPath;
  try {
    const joinBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
    return new URL(normalizedPath, joinBase).toString();
  } catch {
    return `${baseUrl}${normalizedPath}`;
  }
}

export function apiFetch(path: string, init?: RequestInit) {
  const url = resolveApiUrl(path);
  if (init?.credentials) {
    return fetch(url, init);
  }

  if (typeof window !== "undefined") {
    try {
      // Always include credentials so session cookies persist across the client/server origin split.
      // Browsers require Access-Control-Allow-Credentials on the server side when origins differ.
      const withCredentials: RequestCredentials = "include";
      return fetch(url, { ...init, credentials: withCredentials });
    } catch {
      return fetch(url, { ...init, credentials: "include" });
    }
  }

  return fetch(url, { ...init, credentials: "include" });
}
