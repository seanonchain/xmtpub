import { createClient } from "@supabase/supabase-js";

const defaultFetch = ((...args: Parameters<typeof fetch>) => fetch(...args)) as typeof fetch;

if (typeof fetch.preconnect === "function") {
  defaultFetch.preconnect = fetch.preconnect.bind(fetch);
} else {
  defaultFetch.preconnect = async () => {};
}

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
  { auth: { persistSession: false }, global: { fetch: defaultFetch } },
);
