import { Hono } from "hono";
import { z } from "zod";
import { getCookie } from "hono/cookie";
import { createServiceSupabaseClient } from "shared";
import { getSession, SESSION_COOKIE } from "../session";

export function trollboxRoute(app: Hono, supabaseUrl: string, serviceKey: string) {
  const r = new Hono();
  const supabase = createServiceSupabaseClient(supabaseUrl, serviceKey);

  const Body = z.object({
    message: z.string().min(1).max(2000),
    basename: z.string().optional(),
    ens_name: z.string().optional(),
  });

  r.post("/", async (c) => {
    const sessionToken = getCookie(c, SESSION_COOKIE);
    const session = await getSession(sessionToken);
    if (!session) {
      return c.json({ error: "Not authenticated" }, 401);
    }

    let json: unknown;
    try {
      json = await c.req.json();
    } catch {
      return c.json({ error: "Invalid JSON" }, 400);
    }

    const parsed = Body.safeParse(json);
    if (!parsed.success) {
      return c.json({ error: "Invalid payload", details: parsed.error.flatten() }, 400);
    }
    const data = parsed.data;

    const { error } = await supabase.from("trollbox_messages").insert({
      sender_address: session.address,
      basename: data.basename ?? null,
      ens_name: data.ens_name ?? null,
      content: data.message,
    });

    if (error) return c.json({ error: error.message }, 500);
    return c.json({ ok: true });
  });

  app.route("/api/trollbox", r);
}
