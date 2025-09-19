import {
  createPaymentContext as createSharedPaymentContext,
  type PaymentBootstrapConfig,
  type PaymentContext,
  type PaymentFetchOptions,
  type PaymentNetwork,
  type PaymentReceipt,
  type PaymentReceiptHandler,
} from "@shared/x402";

import type { Env } from "./env";

export type {
  PaymentContext,
  PaymentFetchOptions,
  PaymentNetwork,
  PaymentReceipt,
  PaymentReceiptHandler,
};

export async function createPaymentContext(env: Env): Promise<PaymentContext> {
  const config: PaymentBootstrapConfig = {
    network: env.NETWORK,
    cdp: {
      apiKeyId: env.CDP_API_KEY_ID,
      apiKeySecret: env.CDP_API_KEY_SECRET,
      walletSecret: env.CDP_WALLET_SECRET,
    },
  };

  return createSharedPaymentContext(config);
}
