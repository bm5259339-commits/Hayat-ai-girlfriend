export const DEFAULT_CLOUD_BACKEND_URL =
  "https://ais-pre-rnxdea5z7z5zwk2s2nqlhw-330790002935.asia-southeast1.run.app";

const BACKEND_URL_STORAGE_KEY = "hayat_backend_url_v1";

function sanitizeOrigin(raw: string | undefined | null): string {
  if (!raw) return "";
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.origin;
    }
  } catch {
    // Ignore invalid URL
  }
  return "";
}

export function isAndroidApkRuntime(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.location.hostname === "appassets.androidplatform.net" ||
    Boolean((window as Window & { HayatNative?: unknown }).HayatNative)
  );
}

export function getSavedBackendUrl(): string {
  if (typeof window === "undefined") return "";
  try {
    return sanitizeOrigin(window.localStorage.getItem(BACKEND_URL_STORAGE_KEY));
  } catch {
    return "";
  }
}

export function setSavedBackendUrl(url: string): string {
  if (typeof window === "undefined") return "";
  const cleaned = sanitizeOrigin(url);
  try {
    if (cleaned) {
      window.localStorage.setItem(BACKEND_URL_STORAGE_KEY, cleaned);
    } else {
      window.localStorage.removeItem(BACKEND_URL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage failures
  }
  return cleaned;
}

export function getApiBaseUrl(): string {
  const envOrigin = sanitizeOrigin(
    (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env
      ?.VITE_HAYAT_BACKEND_URL
  );
  if (envOrigin) return envOrigin;

  if (typeof window === "undefined") return "";

  const savedOrigin = getSavedBackendUrl();
  if (savedOrigin) return savedOrigin;

  // Inside the GitHub-built Android APK, WebViewAssetLoader serves static assets
  // from https://appassets.androidplatform.net with no local Express server.
  // Route API & WebSocket calls to the hosted Cloud Run backend instead.
  if (isAndroidApkRuntime()) {
    return DEFAULT_CLOUD_BACKEND_URL;
  }

  // Standard web runtime uses same-origin relative /api/* routes.
  return "";
}

export function getApiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const base = getApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export function getLiveWebSocketUrl(path = "/api/hayat/live"): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const base = getApiBaseUrl();

  if (base) {
    const wsBase = base.replace(/^https:/i, "wss:").replace(/^http:/i, "ws:");
    return `${wsBase}${normalizedPath}`;
  }

  if (typeof window === "undefined") {
    return `ws://localhost:3000${normalizedPath}`;
  }

  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}${normalizedPath}`;
}

export interface BackendHealthStatus {
  ok: boolean;
  geminiConfigured: boolean;
  endpoint: string;
}

export async function checkBackendHealth(): Promise<BackendHealthStatus> {
  const endpoint = getApiUrl("/api/health");
  try {
    const res = await fetch(endpoint, { method: "GET" });
    if (!res.ok) {
      return { ok: false, geminiConfigured: false, endpoint };
    }
    const data = (await res.json().catch(() => ({}))) as {
      status?: string;
      geminiConfigured?: boolean;
    };
    return {
      ok: data.status === "ok",
      geminiConfigured: Boolean(data.geminiConfigured),
      endpoint,
    };
  } catch {
    return { ok: false, geminiConfigured: false, endpoint };
  }
}
