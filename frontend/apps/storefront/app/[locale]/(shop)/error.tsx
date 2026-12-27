"use client";

import { Button, ErrorScreen, whatsAppLink } from "@dar-khadija/ui";
import { useLocale, useTranslations } from "next-intl";
import { useEffect } from "react";
import { useShopWhatsApp } from "@/components/ShopWhatsApp";
import { tellProblem } from "@/lib/problems";

/** A page that broke. The menu, the bag and the footer stay around it. */
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("storefront");
  const locale = useLocale();
  const phone = useShopWhatsApp();
  useEffect(() => tellProblem("Page", error), [error]);

  return (
    <ErrorScreen
      title={t("error.title")}
      text={t(phone ? "error.text" : "error.textWithoutContact")}
      retryLabel={t("error.retry")}
      onRetry={retry}
      homeLabel={t("notFound.home")}
      homeHref={`/${locale}`}
    >
      {phone && (
        <Button size="lg" variant="outline" newTab href={whatsAppLink(phone, t("error.greeting"))}>
          {t("contact.whatsApp")}
        </Button>
      )}
    </ErrorScreen>
  );
}
