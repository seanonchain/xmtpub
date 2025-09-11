import { Hono } from "hono";
import { z } from "zod";
import { verifyMessage } from "viem";
import { serverSupabase } from "../supabase";

export function trollboxRoute(app: Hono, supabaseUrl: string, serviceKey: string) {
  const r = new Hono();

  const Body = z.object({
    address: z.string().regex(/^0x[a-fA-F0-9]{40}$/),
    message: z.string().min(1).max(2000),
    signature: z.string().min(1),
    basename: z.string().optional(),
    ens_name: z.string().optional(),
  });

  r.post("/", async (c) => {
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

    const ok = await verifyMessage({
      address: data.address as `0x${string}`,
      message: `xmtpub.com|trollbox|${data.message}`,
      signature: data.signature as `0x${string}`,
    });

    if (!ok) return c.json({ error: "Invalid signature" }, 401);

    const supabase = serverSupabase(supabaseUrl, serviceKey);
    const { error } = await supabase.from("trollbox_messages").insert({
      sender_address: data.address.toLowerCase(),
      basename: data.basename ?? null,
      ens_name: data.ens_name ?? null,
      content: data.message,
    });

    if (error) return c.json({ error: error.message }, 500);
    return c.json({ ok: true });
  });

  app.route("/api/trollbox", r);
}

