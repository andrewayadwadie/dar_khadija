import type { components } from "@dar-khadija/api-client";

/** What an order would be right now, as the server works it out. */
export type Quote = components["schemas"]["CheckoutView"];
/** What the page showed her when she confirmed. The server only compares it. */
export type SeenQuote = components["schemas"]["SeenQuote"];

/** Undefined until the delivery is known: without it there is no total she could agree to. */
export function seenQuote({ lines, shipping, total }: Quote): SeenQuote | undefined {
  if (!shipping || total === null) return undefined;
  return {
    lines: lines.map(({ variantId, quantity, unitPrice }) => ({ variantId, quantity, unitPrice })),
    shippingFee: shipping.fee,
    total,
  };
}
