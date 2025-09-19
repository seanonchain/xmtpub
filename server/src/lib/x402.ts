import type { MiddlewareHandler } from "hono";
import { parsePaymentReceipt } from "@shared/x402";
import type { PaymentNetwork, PaymentReceipt } from "@shared/x402";

type CompiledRoute = {
  pattern: string;
  regex: RegExp;
  priceUsd: number;
  network: PaymentNetwork;
  methods: Set<string>;
  description?: string;
};

export type PaywalledRoute = {
  priceUsd: number;
  network: PaymentNetwork;
  methods?: string[];
  description?: string;
};

export type PaywallConfig = Record<string, PaywalledRoute | number>;

export type X402MiddlewareOptions = {
  sellerAddress: string;
  routes: PaywallConfig;
  onReceipt?: (receipt: PaymentReceipt, context: { route: CompiledRoute; request: Request }) => void | Promise<void>;
};

const DEFAULT_METHODS = new Set(["GET", "POST"]);

function compileRoutes(config: PaywallConfig): CompiledRoute[] {
  return Object.entries(config).map(([pattern, value]) => {
    const routeConfig: PaywalledRoute =
      typeof value === "number"
        ? { priceUsd: value, network: "base" }
        : value;

    const regexPattern = pattern
      .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      .replace(/\\\*/g, ".*?");

    return {
      pattern,
      regex: new RegExp(`^${regexPattern}$`),
      priceUsd: routeConfig.priceUsd,
      network: routeConfig.network,
      methods: new Set(routeConfig.methods?.map((method) => method.toUpperCase()) ?? DEFAULT_METHODS),
      description: routeConfig.description,
    };
  });
}

function findRoute(
  routes: CompiledRoute[],
  pathname: string,
  method: string,
): CompiledRoute | undefined {
  return routes.find((route) => {
    if (!route.methods.has(method)) return false;
    return route.regex.test(pathname);
  });
}

export function createX402Middleware(options: X402MiddlewareOptions): MiddlewareHandler {
  const { sellerAddress, routes, onReceipt } = options;
  const compiledRoutes = compileRoutes(routes);

  return async (c, next) => {
    const url = new URL(c.req.url);
    const method = c.req.method.toUpperCase();
    const matchedRoute = findRoute(compiledRoutes, url.pathname, method);

    if (!matchedRoute) {
      await next();
      return;
    }

    const paymentHeader = c.req.header("x-payment");

    if (!paymentHeader) {
      return c.json(
        {
          amount: matchedRoute.priceUsd.toFixed(3),
          currency: "USDC",
          recipient: sellerAddress,
          network: matchedRoute.network,
          reference: `${method}:${matchedRoute.pattern}`,
          description: matchedRoute.description,
        },
        402,
      );
    }

    c.set("x402:payment", {
      header: paymentHeader,
      route: matchedRoute,
    });

    await next();

    const receipt = parsePaymentReceipt(c.res);
    if (receipt && onReceipt) {
      await onReceipt(receipt, { route: matchedRoute, request: c.req.raw });
    }
  };
}
