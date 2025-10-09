import { createClient } from "@supabase/supabase-js";

type FetchWithPreconnect = typeof fetch & {
  preconnect?: (input: RequestInfo | URL, init?: RequestInit) => Promise<void>;
};

function resolveFetch(): FetchWithPreconnect {
  if (typeof fetch !== "function") {
    throw new Error("Global fetch implementation is required for Supabase client initialization");
  }

  const impl = fetch as FetchWithPreconnect;
  if (typeof impl.preconnect === "function") {
    return impl;
  }

  return ((...args: Parameters<typeof fetch>) => fetch(...args)) as FetchWithPreconnect;
}

export function createServiceSupabaseClient(url: string, serviceRoleKey: string) {
  const fetchImpl = resolveFetch();
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false },
    global: { fetch: fetchImpl },
  });
}
