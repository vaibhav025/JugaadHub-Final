"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";

export class ApiRequestError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

/** Calls one of our API routes with the user's Supabase access token attached. */
export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (init.body !== undefined) headers["Content-Type"] = "application/json";

  let res: Response;
  try {
    res = await fetch(path, {
      method: init.method || (init.body !== undefined || init.form ? "POST" : "GET"),
      headers,
      body: init.form ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
    });
  } catch {
    throw new ApiRequestError(0, "Network error. Check your connection and try again.");
  }

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiRequestError(res.status, payload.error || "Something went wrong. Please try again.", payload.code);
  return payload as T;
}

export const errorMessage = (err: unknown, fallback = "Something went wrong. Please try again.") =>
  err instanceof Error && err.message ? err.message : fallback;

export interface ServerConfig {
  razorpay: boolean;
  withdrawals: boolean;
  demoWallet: boolean;
  demoKyc: boolean;
}

let configPromise: Promise<ServerConfig> | null = null;

/** Which payment / demo features the server currently accepts (cached per page load). */
export function useServerConfig(): ServerConfig | null {
  const [config, setConfig] = useState<ServerConfig | null>(null);
  useEffect(() => {
    configPromise ??= fetch("/api/config")
      .then((r) => r.json())
      .catch(() => ({ razorpay: false, withdrawals: false, demoWallet: false, demoKyc: false }));
    let alive = true;
    configPromise.then((c) => alive && setConfig(c));
    return () => {
      alive = false;
    };
  }, []);
  return config;
}
