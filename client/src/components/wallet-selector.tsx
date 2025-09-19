// import { useAccount, useConnect, useConnectors, useDisconnect } from "wagmi";

export function WalletSelector() {
  // Temporarily disabled per request; restore the Wagmi-powered selector above when ready.
  return null;
}

/*
import { useAccount, useConnect, useConnectors, useDisconnect } from "wagmi";

export function WalletSelector() {
  const { isConnected } = useAccount();
  const { connectAsync, status } = useConnect();
  const { disconnect } = useDisconnect();
  const connectors = useConnectors();

  if (!connectors?.length) return null;

  return (
    <div style={{ display: "inline-block", marginLeft: 12 }}>
      {isConnected ? (
        <button onClick={() => disconnect()} style={{ padding: "6px 10px", border: "1px solid #ddd", borderRadius: 6 }}>
          Disconnect
        </button>
      ) : (
        <details>
          <summary style={{ cursor: "pointer" }}>Wallets</summary>
          <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
            {connectors.map((connector) => (
              <button
                key={connector.uid}
                onClick={() => connectAsync({ connector })}
                disabled={status === "pending"}
                style={{ padding: "6px 10px", border: "1px solid #ddd", borderRadius: 6 }}
                title={connector.name}
              >
                {connector.name}
              </button>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
*/
