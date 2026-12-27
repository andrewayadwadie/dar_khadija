"use client";

import { Button } from "@dar-khadija/ui";
import { useLocale, useTranslations } from "next-intl";
import type { Section } from "@/lib/navigation";
import { Refused } from "./Refused";

const ownerOnly: Section["permission"][] = ["admins.manage", "audit.read"];

/** For a page that was opened by its address. */
export function NoAccess({ section }: { section: Section }) {
  const t = useTranslations("dashboard");
  const locale = useLocale();

  return (
    <Refused
      title={t("noAccess.title")}
      text={t(
        ownerOnly.includes(section.permission) ? "noAccess.owner" : "noAccess.ownerAndManager",
        {
          page: t(`nav.${section.key}`),
        },
      )}
    >
      <Button size="lg" href={`/${locale}/orders`}>
        {t("noAccess.orders")}
      </Button>
      <Button size="lg" variant="ghost" href={`/${locale}`}>
        {t("nav.overview")}
      </Button>
    </Refused>
  );
}
