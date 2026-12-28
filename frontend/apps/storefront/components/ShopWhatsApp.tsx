"use client";

import { createContext, type ReactNode, useContext } from "react";

const Phone = createContext<string | null>(null);

/** The shop's number for the error page, which gets nothing from the server (app/[locale]/(shop)/error.tsx). */
export function ShopWhatsApp({ phone, children }: { phone: string | null; children: ReactNode }) {
  return <Phone value={phone}>{children}</Phone>;
}

export const useShopWhatsApp = () => useContext(Phone);
