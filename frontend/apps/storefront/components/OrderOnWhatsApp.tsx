"use client";

import { WhatsAppButton } from "@dar-khadija/ui";
import { usePathname } from "next/navigation";

/** On every page but the checkout, where it could lead her away from an order she is about to place. */
export function OrderOnWhatsApp({ phone, greeting }: { phone: string; greeting: string }) {
  const inCheckout = /^\/[^/]+\/checkout(\/|$)/.test(usePathname());
  return inCheckout ? null : <WhatsAppButton phone={phone} text={greeting} />;
}
