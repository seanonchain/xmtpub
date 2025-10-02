import { CdpClient } from "@coinbase/cdp-sdk";
import { decodeXPaymentResponse, wrapFetchWithPayment } from "x402-fetch";
import { withPayment } from "x402-mcp";
import { base, baseSepolia } from "viem/chains";
import { createPublicClient, createWalletClient, http } from "viem";
import type { WalletClient } from "viem";
import { toAccount } from "viem/accounts";
import type { Account } from "viem/accounts";

const chainMap = {
  base,
  "base-sepolia": baseSepolia,
} as const;

export type PaymentNetwork = keyof typeof chainMap;

type CdpAccount = Awaited<ReturnType<CdpClient["evm"]["getOrCreateAccount"]>>;

export type PaymentBootstrapConfig = {
  network: PaymentNetwork;
  cdp: {
    apiKeyId: string;
    apiKeySecret: string;
    walletSecret: string;
  };
  accountLabels?: {
    purchaser?: string;
    seller?: string;
  };
};

export type PaymentReceipt = {
  transaction?: string;
  network?: string;
  payer?: string;
  raw?: string;
  [key: string]: unknown;
};

export type PaymentReceiptHandler = (receipt: PaymentReceipt) => void | Promise<void>;

export type PaymentFetchOptions = {
  fetchImpl?: typeof fetch;
  onReceipt?: PaymentReceiptHandler;
  maxValue?: bigint;
};

export type PaymentContext = {
  network: PaymentNetwork;
  purchaserAccount: Account;
  sellerAccount: Account;
  walletClient: WalletClient;
  wrapFetch: (options?: PaymentFetchOptions) => typeof fetch;
  withPaymentClient: <T>(client: T) => Promise<T>;
  registerReceiptHandler: (handler: PaymentReceiptHandler) => void;
  parseReceipt: (response: Response) => PaymentReceipt | null;
};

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

export function parsePaymentReceiptHeader(header: string): PaymentReceipt {
  try {
    const parsed = JSON.parse(header) as Record<string, unknown>;
    const receipt: PaymentReceipt = { ...parsed };

    if (typeof parsed.transaction === "string") receipt.transaction = parsed.transaction;
    if (typeof parsed.network === "string") receipt.network = parsed.network;
    if (typeof parsed.payer === "string") receipt.payer = parsed.payer;

    return { ...receipt, raw: header };
  } catch {
    try {
      const decoded = decodeXPaymentResponse(header);
      return {
        transaction: decoded.transaction,
        network: decoded.network,
        payer: decoded.payer,
        raw: header,
        success: decoded.success,
      } satisfies PaymentReceipt;
    } catch {
      return { raw: header };
    }
  }
}

export function parsePaymentReceipt(response: Response): PaymentReceipt | null {
  const header = response.headers.get("x402-payment-response");
  if (!header) return null;
  return parsePaymentReceiptHeader(header);
}

function createReceiptAwareFetch(
  walletClient: WalletClient,
  receiptHandlers: PaymentReceiptHandler[],
  options?: PaymentFetchOptions,
): typeof fetch {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const paidFetcher = wrapFetchWithPayment(fetchImpl, walletClient as any, options?.maxValue);

  const wrapped = (async (input, init) => {
    const response = await paidFetcher(input as Request | string, init);
    const receipt = parsePaymentReceipt(response);

    if (receipt) {
      if (options?.onReceipt) await options.onReceipt(receipt);

      for (const handler of receiptHandlers) {
        try {
          await handler(receipt);
        } catch (error) {
          console.error("x402 receipt handler error", error);
        }
      }
    }

    return response;
  }) as typeof fetch;

  if (typeof (fetchImpl as any).preconnect === "function") {
    (wrapped as any).preconnect = (fetchImpl as any).preconnect.bind(fetchImpl);
  }

  return wrapped;
}

export async function createPaymentContext(config: PaymentBootstrapConfig): Promise<PaymentContext> {
  const network = config.network;
  const chain = chainMap[network];
  const purchaserLabel = config.accountLabels?.purchaser ?? "Purchaser";
  const sellerLabel = config.accountLabels?.seller ?? "Seller";

  const cdp = new CdpClient({
    apiKeyId: config.cdp.apiKeyId,
    apiKeySecret: config.cdp.apiKeySecret,
    walletSecret: config.cdp.walletSecret,
  });

  const purchaserCdpAccount = await cdp.evm.getOrCreateAccount({ name: purchaserLabel });
  await ensurePurchaserFunds(cdp, purchaserCdpAccount, network);
  const purchaserAccount = toAccount(purchaserCdpAccount);

  const walletClient = createWalletClient({
    account: purchaserAccount,
    chain,
    transport: http(),
  }) as WalletClient;

  const sellerAccount = toAccount(
    await cdp.evm.getOrCreateAccount({ name: sellerLabel }),
  );

  const receiptHandlers: PaymentReceiptHandler[] = [];

  return {
    network,
    purchaserAccount,
    sellerAccount,
    walletClient,
    wrapFetch: (options) => createReceiptAwareFetch(walletClient, receiptHandlers, options),
    withPaymentClient: async <T>(client: T) => withPayment(client as any, { account: purchaserAccount, network }) as Promise<T>,
    registerReceiptHandler: (handler: PaymentReceiptHandler) => {
      receiptHandlers.push(handler);
    },
    parseReceipt: parsePaymentReceipt,
  };
}
