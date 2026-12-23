"use client";

import { ApiProvider } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { askToSignIn } from "@/lib/auth/leaveAccount";
import { sendWithRenewal } from "@/lib/auth/renewSession";
import { useIsCustomer } from "@/lib/shop/ShopProvider";

/** The API for the pages of a signed-in customer. A sign-in that has ended leads to the sign-in page, and back here. */
export function CustomerApi({ locale, children }: { locale: Locale; children: ReactNode }) {
  const [send] = useState(() => sendWithRenewal(() => askToSignIn(locale)));
  useSignedOutElsewhere(locale);

  return (
    // The session comes as cookies of the storefront's own address.
    <ApiProvider baseUrl="" fetch={send}>
      {children}
    </ApiProvider>
  );
}

/** She logged out in another tab, or changed her phone in another browser: this page still shows her details. */
function useSignedOutElsewhere(locale: Locale) {
  const isCustomer = useIsCustomer();
  const wasCustomer = useRef(false);

  useEffect(() => {
    // Until the server has answered she only seems to be a guest.
    if (wasCustomer.current && !isCustomer) askToSignIn(locale);
    wasCustomer.current = isCustomer;
  }, [isCustomer, locale]);
}
