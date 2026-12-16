"use client";

import { Button, type ButtonProps, Drawer, IconButton, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { OpenDialog } from "@/lib/use-dialog-state";

/** The panel of the add and edit forms. The main button submits the form with the given id. */
export function AdminDrawer({
  dialog: { open, close },
  title,
  form,
  submit,
  loading,
  children,
}: {
  dialog: OpenDialog;
  title: string;
  form: string;
  submit: string;
  loading: ButtonProps["loading"];
  children: ReactNode;
}) {
  const t = useTranslations("dashboard.common");
  const { t: ui } = useLocale();

  return (
    <Drawer open={open} onClose={close} label={title} className="max-w-115!">
      <div className="flex flex-none items-center justify-between gap-4 border-b border-line px-6 py-4.5">
        <h2 className="font-display text-heading-3 text-ink-heading">{title}</h2>
        <IconButton
          icon="close"
          variant="outline"
          label={ui("close")}
          onClick={close}
          className="border-line!"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-6">{children}</div>
      <div className="flex flex-none flex-wrap gap-3 border-t border-line px-6 py-4">
        <Button type="submit" form={form} loading={loading}>
          {submit}
        </Button>
        <Button variant="ghost" onClick={close}>
          {t("cancel")}
        </Button>
      </div>
    </Drawer>
  );
}
