import { createClient } from "@supabase/supabase-js";

export function serverSupabase(url: string, serviceKey: string) {
  return createClient(url, serviceKey, {
    auth: { persistSession: false },
    global: { fetch: fetch as any },
  });
}

