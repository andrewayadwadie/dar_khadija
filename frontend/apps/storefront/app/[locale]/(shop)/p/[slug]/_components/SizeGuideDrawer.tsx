"use client";

import { Button, Drawer, IconButton, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { type ProductSizeGuide, SizeGuideContent } from "./SizeGuideContent";

export function SizeGuideDrawer({ guide }: { guide: ProductSizeGuide }) {
  const label = useTranslations("storefront.product.details")("guide");
  const { t } = useLocale();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant="link" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Drawer open={open} onClose={() => setOpen(false)} label={label}>
        <div className="grid min-w-0 gap-4 p-5">
          <header className="flex items-center justify-between gap-3">
            <h2 className="text-heading-3 wrap-anywhere text-ink-heading">{guide.title}</h2>
            <IconButton icon="close" label={t("close")} onClick={() => setOpen(false)} />
          </header>
          <SizeGuideContent guide={guide} />
        </div>
      </Drawer>
    </>
  );
}
