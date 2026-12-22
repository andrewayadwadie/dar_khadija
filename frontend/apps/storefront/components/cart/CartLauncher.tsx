"use client";

import type { Locale } from "@dar-khadija/i18n";
import type { HeaderProps } from "@dar-khadija/ui";
import { usePathname } from "next/navigation";
import { type ComponentType, useRef, useState } from "react";
import { SearchLauncher } from "../search/SearchLauncher";
import type { CartDrawerProps } from "./CartDrawer";

/**
 * The header, whose bag icon opens the bag's drawer. The drawer's code loads on first use. Until then,
 * without JavaScript, and on the bag's own page the icon is only a link to that page.
 */
export function CartLauncher({ locale, ...props }: HeaderProps & { locale: Locale }) {
  const { cartHref } = props;
  const [Drawer, setDrawer] = useState<ComponentType<CartDrawerProps>>();
  const [open, setOpen] = useState(false);
  const [visit, setVisit] = useState(0);
  const opening = useRef(false);
  const onItsPage = usePathname() === cartHref;

  function openCart() {
    if (opening.current) return;
    opening.current = true;
    import("./CartDrawer").then(
      (loaded) => {
        opening.current = false;
        setDrawer(() => loaded.CartDrawer);
        setVisit((count) => count + 1);
        setOpen(true);
      },
      () => {
        // The connection dropped: the page may still open.
        opening.current = false;
        window.location.assign(cartHref);
      },
    );
  }

  return (
    <>
      <SearchLauncher {...props} locale={locale} onCart={onItsPage ? undefined : openCart} />
      {Drawer && (
        <Drawer
          open={open}
          onClose={() => setOpen(false)}
          locale={locale}
          cartHref={cartHref}
          visit={visit}
        />
      )}
    </>
  );
}
