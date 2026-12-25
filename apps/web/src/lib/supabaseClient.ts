"use client";

import { isCapacitorIos } from "./platformBridge";

export interface SupabaseUser {
  id: string;
  email: string;
}

export interface SupabaseSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // unix seconds
  user: SupabaseUser;
}

const SESSION_KEY = "holdemlab.supabase.session.v1";

function getConfig(): { url: string; anonKey: string } | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const anonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

export function isSupabaseConfigured(): boolean {
  return getConfig() !== null;
}

export function getStoredSession(): SupabaseSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SupabaseSession;
    if (!parsed?.accessToken || !parsed?.user?.id) return null;
    return parsed;
  } catch {
    return null;
  }
}

function storeSession(session: SupabaseSession | null): void {
  if (typeof window === "undefined") return;
  try {
    if (session) {
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } else {
      window.localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

async function fetchUser(
  url: string,
  anonKey: string,
  accessToken: string
): Promise<SupabaseUser> {
  const res = await fetch(`${url}/auth/v1/user`, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${accessToken}`,
    },
  });
  if (!res.ok) {
    throw new Error("Could not verify signed-in user.");
  }
  const data = (await res.json()) as { id?: string; email?: string };
  if (!data.id) throw new Error("Invalid user response from Supabase.");
  return { id: data.id, email: data.email ?? "" };
}

/** Handles OAuth / magic-link redirect tokens in location.hash and scrubs the URL. */
export async function captureSessionFromHash(): Promise<SupabaseSession | null> {
  const cfg = getConfig();
  if (!cfg || typeof window === "undefined" || !window.location.hash) {
    return null;
  }
  const raw = window.location.hash.replace(/^#/, "");
  if (!raw.includes("access_token=")) return null;

  const params = new URLSearchParams(raw);
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token") ?? "";
  const expiresIn = Number(params.get("expires_in") ?? "3600");
  if (!accessToken) return null;

  // Scrub tokens from address bar immediately
  window.history.replaceState(
    null,
    "",
    window.location.pathname + window.location.search
  );

  const user = await fetchUser(cfg.url, cfg.anonKey, accessToken);
  const session: SupabaseSession = {
    accessToken,
    refreshToken,
    expiresAt: Math.floor(Date.now() / 1000) + expiresIn,
    user,
  };
  storeSession(session);
  return session;
}

/** Handles OAuth / magic-link redirect tokens from a full deep-link URL (e.g. holdemlab://auth-callback#access_token=...). */
export async function captureSessionFromUrl(
  rawUrl: string
): Promise<SupabaseSession | null> {
  const cfg = getConfig();
  if (!cfg || !rawUrl) return null;
  const hashIdx = rawUrl.indexOf("#");
  if (hashIdx === -1) return null;
  const raw = rawUrl.slice(hashIdx + 1);
  if (!raw.includes("access_token=")) return null;

  const params = new URLSearchParams(raw);
  const accessToken = params.get("access_token");
  const refreshToken = params.get("refresh_token") ?? "";
  const expiresIn = Number(params.get("expires_in") ?? "3600");
  if (!accessToken) return null;

  const user = await fetchUser(cfg.url, cfg.anonKey, accessToken);
  const session: SupabaseSession = {
    accessToken,
    refreshToken,
    expiresAt: Math.floor(Date.now() / 1000) + expiresIn,
    user,
  };
  storeSession(session);
  return session;
}

export async function sendMagicLink(email: string): Promise<void> {
  const cfg = getConfig();
  if (!cfg) throw new Error("Supabase is not configured.");
  const redirectTo = isCapacitorIos()
    ? "holdemlab://auth-callback"
    : typeof window !== "undefined"
      ? `${window.location.origin}/account`
      : undefined;
  const res = await fetch(`${cfg.url}/auth/v1/otp`, {
    method: "POST",
    headers: {
      apikey: cfg.anonKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: email.trim(),
      create_user: true,
      email_redirect_to: redirectTo,
    }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { msg?: string; error_description?: string };
    throw new Error(err.msg ?? err.error_description ?? "Failed to send magic link.");
  }
}

export async function signInWithPassword(
  email: string,
  password: string
): Promise<SupabaseSession> {
  const cfg = getConfig();
  if (!cfg) throw new Error("Supabase is not configured.");
  const res = await fetch(`${cfg.url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: cfg.anonKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email: email.trim(), password }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    user?: { id: string; email?: string };
    error_description?: string;
    msg?: string;
  };
  if (!res.ok || !data.access_token || !data.user?.id) {
    throw new Error(data.error_description ?? data.msg ?? "Invalid email or password.");
  }
  const session: SupabaseSession = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? "",
    expiresAt: Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600),
    user: { id: data.user.id, email: data.user.email ?? email.trim() },
  };
  storeSession(session);
  return session;
}

export async function signUpWithPassword(
  email: string,
  password: string
): Promise<{ session: SupabaseSession | null; needsConfirmation: boolean }> {
  const cfg = getConfig();
  if (!cfg) throw new Error("Supabase is not configured.");
  const res = await fetch(`${cfg.url}/auth/v1/signup`, {
    method: "POST",
    headers: {
      apikey: cfg.anonKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email: email.trim(), password }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    user?: { id: string; email?: string };
    error_description?: string;
    msg?: string;
  };
  if (!res.ok) {
    throw new Error(data.error_description ?? data.msg ?? "Sign-up failed.");
  }
  if (data.access_token && data.user?.id) {
    const session: SupabaseSession = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token ?? "",
      expiresAt: Math.floor(Date.now() / 1000) + (data.expires_in ?? 3600),
      user: { id: data.user.id, email: data.user.email ?? email.trim() },
    };
    storeSession(session);
    return { session, needsConfirmation: false };
  }
  return { session: null, needsConfirmation: true };
}

export function getOAuthUrl(provider: "google" | "github"): string | null {
  const cfg = getConfig();
  if (!cfg || typeof window === "undefined") return null;
  const redirect = encodeURIComponent(`${window.location.origin}/account`);
  return `${cfg.url}/auth/v1/authorize?provider=${provider}&redirect_to=${redirect}`;
}

export async function signOut(): Promise<void> {
  const cfg = getConfig();
  const session = getStoredSession();
  storeSession(null);
  if (cfg && session) {
    await fetch(`${cfg.url}/auth/v1/logout`, {
      method: "POST",
      headers: {
        apikey: cfg.anonKey,
        Authorization: `Bearer ${session.accessToken}`,
      },
    }).catch(() => {});
  }
}

export async function restRequest<T>(
  session: SupabaseSession,
  path: string,
  init?: RequestInit
): Promise<T> {
  const cfg = getConfig();
  if (!cfg) throw new Error("Supabase is not configured.");
  const headers = new Headers(init?.headers);
  headers.set("apikey", cfg.anonKey);
  headers.set("Authorization", `Bearer ${session.accessToken}`);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(`${cfg.url}/rest/v1/${path}`, {
    ...init,
    headers,
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Sync request failed (${res.status}): ${body || res.statusText}`);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
