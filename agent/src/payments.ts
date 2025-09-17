import { CdpClient } from "@coinbase/cdp-sdk";
import { wrapFetchWithPayment } from "x402-fetch";
import { withPayment } from "x402-mcp";
import { base, baseSepolia } from "viem/chains";
import { createPublicClient, createWalletClient, http } from "viem";
import { toAccount } from "viem/accounts";
import type { Account } from "viem/accounts";
import type { Env } from "./env";

const chainMap = {
  base,
  "base-sepolia": baseSepolia,
} as const;

export type PaymentNetwork = Env["NETWORK"];

type CdpAccount = Awaited<ReturnType<CdpClient["evm"]["getOrCreateAccount"]>>;

export type PaymentContext = {
  network: PaymentNetwork;
  purchaserAccount: Account;
  sellerAccount: Account;
  wrapFetch: (options?: { fetchImpl?: typeof fetch; onReceipt?: PaymentReceiptHandler }) => typeof fetch;
  withPaymentClient: (client: unknown) => Promise<unknown>;
  registerReceiptHandler: (handler: PaymentReceiptHandler) => void;
};

export type PaymentReceipt = Record<string, unknown>;
export type PaymentReceiptHandler = (receipt: PaymentReceipt) => void | Promise<void>;

async function ensurePurchaserFunds(
  cdp: CdpClient,
  account: CdpAccount,
  network: PaymentNetwork,
) {
  if (network !== "base-sepolia") return;

  const { balances } = await account.listTokenBalances({ network });

  const usdcBalance = balances.find((balance) => balance.token.symbol === "USDC");

  const needsFunds = !usdcBalance || Number(usdcBalance.amount) < 500_000;
  if (!needsFunds) return;

  const { transactionHash } = await cdp.evm.requestFaucet({
    address: account.address,
    network,
    token: "usdc",
  });

  const chain = chainMap[network];
  const publicClient = createPublicClient({ chain, transport: http() });
  const receipt = await publicClient.waitForTransactionReceipt({ hash: transactionHash });
  if (receipt.status !== "success") {
    throw new Error("Failed to receive funds from faucet");
  }
}

export async function createPaymentContext(env: Env): Promise<PaymentContext> {
  const network = env.NETWORK;
  const chain = chainMap[network];

  const cdp = new CdpClient({
    apiKeyId: env.CDP_API_KEY_ID,
    apiKeySecret: env.CDP_API_KEY_SECRET,
    walletSecret: env.CDP_WALLET_SECRET,
  });

  const purchaserCdpAccount = await cdp.evm.getOrCreateAccount({ name: "Purchaser" });
  await ensurePurchaserFunds(cdp, purchaserCdpAccount, network);
  const purchaserAccount = toAccount(purchaserCdpAccount);

  const walletClient = createWalletClient({
    account: purchaserAccount,
    chain,
    transport: http(),
  });

  const sellerAccount = toAccount(
    await cdp.evm.getOrCreateAccount({ name: "Seller" }),
  );

  const receiptHandlers: PaymentReceiptHandler[] = [];

  const notifyHandlers = async (receipt: PaymentReceipt) => {
    for (const handler of receiptHandlers) {
      try {
        await handler(receipt);
      } catch (error) {
        console.error("x402 receipt handler error", error);
      }
    }
  };

  return {
    network,
    purchaserAccount,
    sellerAccount,
    wrapFetch: (options) => {
      const fetchImpl = options?.fetchImpl ?? fetch;
      const paidFetcher = wrapFetchWithPayment(fetchImpl, walletClient as any);
      const wrapped = (async (input, init) => {
        const response = await paidFetcher(input, init);
        const receiptHeader = response.headers.get("x402-payment-response");
        if (receiptHeader) {
          try {
            const receipt = JSON.parse(receiptHeader) as PaymentReceipt;
            if (options?.onReceipt) await options.onReceipt(receipt);
            await notifyHandlers(receipt);
          } catch (error) {
            console.warn("Failed to parse x402 receipt header", error);
          }
        }
        return response;
      }) as typeof fetch;
      if (typeof (fetchImpl as any).preconnect === "function") {
        (wrapped as any).preconnect = (fetchImpl as any).preconnect.bind(fetchImpl);
      }
      return wrapped;
    },
    withPaymentClient: async (client: unknown) =>
      withPayment(client as any, { account: purchaserAccount, network }),
    registerReceiptHandler: (handler: PaymentReceiptHandler) => {
      receiptHandlers.push(handler);
    },
  };
}
