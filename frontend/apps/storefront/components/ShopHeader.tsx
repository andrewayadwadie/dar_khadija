"use client";

import type { Locale } from "@dar-khadija/i18n";
import { animate, useReducedMotionSafe } from "@dar-khadija/motion";
import { type HeaderProps, useLocale } from "@dar-khadija/ui";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { signInHere, signInPath } from "@/lib/auth/returnPath";
import { useCartCount, useFavouriteCount, useIsCustomer } from "@/lib/shop/ShopProvider";
import { CartLauncher } from "./cart/CartLauncher";

interface ShopHeaderProps extends HeaderProps {
  locale: Locale;
  /** What the account's link is called while she is not signed in. */
  signInLabel: string;
}

export function ShopHeader({ locale, signInLabel, ...props }: ShopHeaderProps) {
  const { num } = useLocale(locale);
  const isCustomer = useIsCustomer();
  const pathname = usePathname();
  const router = useRouter();
  const cartCount = useCartCount();
  const wishCount = useFavouriteCount();
  const reduced = useReducedMotionSafe();
  const lastCount = useRef(cartCount);
  const t = useTranslations("storefront.quickAdd");

  useEffect(() => {
    const increased = cartCount > lastCount.current;
    lastCount.current = cartCount;
    if (!increased) return;
    const target = document.querySelector("[data-cart-target]");
    const badge = target?.querySelector("[data-icon-count]");
    if (!target || !badge) return;

    target.setAttribute("data-cart-confirmation", "");
    const motion = reduced
      ? animate(badge, { opacity: [0.25, 1] }, { duration: 0.25 })
      : animate(badge, { scale: [1, 1.3, 1] }, { duration: 0.4, delay: 0.2 });
    const timer = window.setTimeout(() => target.removeAttribute("data-cart-confirmation"), 1400);
    return () => {
      motion.stop();
      window.clearTimeout(timer);
      target.removeAttribute("data-cart-confirmation");
    };
  }, [cartCount, reduced]);

  return (
    <>
      <CartLauncher
        {...props}
        // The query, such as the colour she chose, is only known when she presses the link.
        {...(!isCustomer && {
          accountLabel: signInLabel,
          accountHref: signInPath(locale, pathname),
          onAccount: () => router.push(signInHere(locale)),
        })}
        locale={locale}
        cartCount={cartCount}
        wishCount={wishCount}
      />
      <span role="status" className="sr-only">
        {cartCount > 0 && t("bagCount", { count: num(cartCount) })}
      </span>
    </>
  );
}
