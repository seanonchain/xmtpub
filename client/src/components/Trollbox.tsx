import { useState } from "react";
import { useTrollboxRealtime } from "../lib/useRealtime";
import { useAccount, useSignMessage } from "wagmi";

export default function Trollbox() {
  const { messages } = useTrollboxRealtime();
  const { address } = useAccount();
  const { signMessageAsync } = useSignMessage();
  const [value, setValue] = useState("");

  const disabled = !address || !value.trim();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (disabled) return;

    const payload = {
      address,
      message: value.trim(),
      signature: await signMessageAsync({
        account: address as `0x${string}`,
        message: `xmtpub.com|trollbox|${value.trim()}`,
      }),
    };

    try {
      const res = await fetch("/api/trollbox", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(await res.text());
      setValue("");
    } catch (err) {
      alert("Failed to send: " + (err as Error).message);
    }
  }

  return (
    <div className="trollbox">
      <div className="scroller">
        <div className="section-title" style={{ padding: "12px 16px" }}>Trollbox</div>
        {messages.map((m) => (
          <div key={(m as any).id} className="msg">
            <div className="meta">
              {shortName((m as any).basename ?? (m as any).ens_name ?? (m as any).sender_address)} · {new Date((m as any).created_at).toLocaleString()}
            </div>
            <div className="content">{(m as any).content}</div>
          </div>
        ))}
      </div>
      <form onSubmit={submit}>
        <textarea
          placeholder={address ? "Say something chaotic…but kind." : "Connect a wallet to chat in Trollbox"}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={!address}
        />
        <button disabled={disabled} type="submit">Send</button>
      </form>
    </div>
  );
}

function shortName(s: string) {
  if (s?.startsWith("0x") && s.length === 42) return s.slice(0, 6) + "…" + s.slice(-4);
  return s ?? "anon";
}

