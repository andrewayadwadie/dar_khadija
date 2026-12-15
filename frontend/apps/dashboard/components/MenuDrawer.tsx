"use client";

import { Drawer, IconButton, LanguageSwitch, ThemeToggle, useLocale } from "@dar-khadija/ui";
import { type ReactNode, useState } from "react";

export interface MenuDrawerProps {
  /** Between the language and theme buttons, which stay in view while the sections scroll. */
  footer: ReactNode;
  children: ReactNode;
}

/** The menu button of small screens, with the sidebar in a drawer. */
export function MenuDrawer({ footer, children }: MenuDrawerProps) {
  const { t } = useLocale();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <IconButton
        icon="menu"
        label={t("menu")}
        aria-haspopup="dialog"
        className="lg:hidden"
        onClick={() => setOpen(true)}
      />
      <Drawer open={open} onClose={close} label={t("menu")} side="start" className="max-w-80!">
        <IconButton
          icon="close"
          label={t("close")}
          onClick={close}
          className="absolute! end-3 top-5"
        />
        <div
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
          onClick={(event) => {
            if ((event.target as Element).closest("a")) close();
          }}
        >
          {children}
        </div>
        <div className="flex items-center justify-between border-t border-line px-5 py-4">
          <LanguageSwitch />
          {footer}
          <ThemeToggle />
        </div>
      </Drawer>
    </>
  );
}
