import type { AxiosRequestConfig, AxiosResponse } from "axios";

type CacheEntry = {
  key: string;
  url: string;
  params?: unknown;
  response: AxiosResponse;
  fingerprint: string;
  expiresAt: number;
  lastAccessedAt: number;
  routePath: string;
};

export type ActiveCacheTarget = {
  key: string;
  url: string;
  params?: unknown;
  fingerprint: string;
};

const DEFAULT_TTL_MS = 30_000; // 30 seconds for lists & details
const DASHBOARD_TTL_MS = 45_000; // 45 seconds for dashboards & account profiles
const MAX_CACHE_ENTRIES = 150;

const responseCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<AxiosResponse>>();

function currentRoutePath(): string {
  if (typeof window === "undefined") return "";
  return window.location.pathname || "";
}

export function computeDataFingerprint(data: unknown): string {
  try {
    const serialized = JSON.stringify(data) ?? "";
    let hash = 2166136261;
    for (let i = 0; i < serialized.length; i += 1) {
      hash ^= serialized.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return `${serialized.length}:${(hash >>> 0).toString(36)}`;
  } catch {
    return `${Date.now()}`;
  }
}

function serializeParams(params: unknown): string {
  if (!params || typeof params !== "object") return "";
  const entries = Object.entries(params as Record<string, unknown>)
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .sort(([a], [b]) => a.localeCompare(b));
  if (entries.length === 0) return "";
  return entries.map(([k, v]) => `${k}=${String(v)}`).join("&");
}

export function buildApiCacheKey(
  url: string,
  params: unknown,
  token: string | null,
): string {
  const tokenTag = token ? token.slice(-12) : "anon";
  const normalizedUrl = url.replace(/\/+$/, "");
  const query = serializeParams(params);
  return `${tokenTag}::${normalizedUrl}${query ? `?${query}` : ""}`;
}

export function getTtlForUrl(url: string): number {
  if (/\/(dashboard|account)(\?|$)/i.test(url)) {
    return DASHBOARD_TTL_MS;
  }
  return DEFAULT_TTL_MS;
}

export function getCachedApiResponse(key: string): AxiosResponse | null {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    return null;
  }
  entry.lastAccessedAt = Date.now();
  entry.routePath = currentRoutePath();
  return entry.response;
}

export function setCachedApiResponse(
  key: string,
  response: AxiosResponse,
  ttlMs: number,
  meta?: { url?: string; params?: unknown },
): void {
  if (!responseCache.has(key) && responseCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey !== undefined) responseCache.delete(oldestKey);
  }
  const now = Date.now();
  const existing = responseCache.get(key);
  responseCache.set(key, {
    key,
    url: meta?.url ?? existing?.url ?? response.config?.url ?? "",
    params: meta?.params !== undefined ? meta.params : existing?.params,
    response,
    fingerprint: computeDataFingerprint(response.data),
    expiresAt: now + ttlMs,
    lastAccessedAt: now,
    routePath: currentRoutePath(),
  });
}

export function updateCachedEntryAndCheckChanged(
  key: string,
  freshResponse: AxiosResponse,
  ttlMs: number,
  meta?: { url?: string; params?: unknown },
  expectedFingerprint?: string,
): boolean {
  const existing = responseCache.get(key);
  if (!existing || (expectedFingerprint !== undefined && existing.fingerprint !== expectedFingerprint)) {
    return false;
  }
  const nextFingerprint = computeDataFingerprint(freshResponse.data);
  const changed = existing.fingerprint !== nextFingerprint;
  const now = Date.now();

  responseCache.set(key, {
    key,
    url: meta?.url ?? existing?.url ?? freshResponse.config?.url ?? "",
    params: meta?.params !== undefined ? meta.params : existing?.params,
    response: freshResponse,
    fingerprint: nextFingerprint,
    expiresAt: now + ttlMs,
    lastAccessedAt: existing?.lastAccessedAt ?? now,
    routePath: existing?.routePath ?? currentRoutePath(),
  });

  return changed;
}

export function getActiveRouteCacheTargets(
  routePath: string,
): ActiveCacheTarget[] {
  const targets: CacheEntry[] = [];
  for (const entry of responseCache.values()) {
    if (!entry.url || entry.url.includes("/auth/")) continue;
    if (entry.routePath !== routePath) continue;
    targets.push(entry);
  }
  return targets
    .sort((a, b) => b.lastAccessedAt - a.lastAccessedAt)
    .map(({ key, url, params, fingerprint }) => ({ key, url, params, fingerprint }));
}

export function getInFlightApiRequest(key: string): Promise<AxiosResponse> | undefined {
  return inFlightRequests.get(key);
}

export function setInFlightApiRequest(
  key: string,
  promise: Promise<AxiosResponse>,
): void {
  inFlightRequests.set(key, promise);
  promise.finally(() => {
    if (inFlightRequests.get(key) === promise) {
      inFlightRequests.delete(key);
    }
  });
}

function invalidateByPrefixes(prefixes: string[]): void {
  for (const key of responseCache.keys()) {
    const separatorIndex = key.indexOf("::");
    const urlPart = separatorIndex >= 0 ? key.slice(separatorIndex + 2) : key;
    if (prefixes.some((prefix) => urlPart.startsWith(prefix))) {
      responseCache.delete(key);
    }
  }
}

export function invalidateCacheForMutation(url: string | undefined): void {
  if (!url) {
    clearApiCache();
    return;
  }

  const clean = url.split("?")[0].replace(/\/+$/, "");

  if (clean.startsWith("/provider/spaces")) {
    invalidateByPrefixes(["/provider/spaces", "/provider/dashboard", "/provider/service-packages"]);
    return;
  }
  if (clean.startsWith("/provider/equipment")) {
    invalidateByPrefixes(["/provider/equipment", "/provider/dashboard", "/provider/service-packages"]);
    return;
  }
  if (clean.startsWith("/provider/chemicals")) {
    invalidateByPrefixes(["/provider/chemicals", "/provider/service-packages"]);
    return;
  }
  if (clean.startsWith("/provider/maintenance")) {
    invalidateByPrefixes(["/provider/maintenance", "/provider/dashboard"]);
    return;
  }
  if (clean.startsWith("/provider/service-packages") || clean.startsWith("/provider/services")) {
    invalidateByPrefixes(["/provider/service-packages", "/provider/services", "/provider/dashboard"]);
    return;
  }
  if (clean.startsWith("/provider/bookings")) {
    invalidateByPrefixes(["/provider/bookings", "/provider/payments", "/provider/dashboard", "/provider/spaces"]);
    return;
  }
  if (clean.startsWith("/booking-cases")) {
    invalidateByPrefixes(["/booking-cases", "/provider/bookings", "/provider/payments"]);
    return;
  }
  if (clean.startsWith("/account")) {
    invalidateByPrefixes(["/account", "/provider/account"]);
    return;
  }
  if (clean.startsWith("/provider/account")) {
    invalidateByPrefixes(["/provider/account", "/account"]);
    return;
  }
  if (clean.startsWith("/admin/")) {
    invalidateByPrefixes(["/admin/"]);
    return;
  }

  invalidateByPrefixes([clean]);
}

function readHeaderFlag(config: AxiosRequestConfig | undefined, name: string): boolean {
  const headers = config?.headers as Record<string, unknown> | undefined;
  if (!headers) return false;
  const lower = name.toLowerCase();
  return headers[name] === "true" || headers[lower] === "true";
}

export function shouldBypassCache(config?: AxiosRequestConfig): boolean {
  if (typeof window === "undefined") return true;
  return readHeaderFlag(config, "X-Bypass-Cache");
}

export function clearApiCache(): void {
  responseCache.clear();
  inFlightRequests.clear();
}
