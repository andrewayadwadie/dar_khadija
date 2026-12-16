"use client";

import { useLocale } from "@dar-khadija/ui";
import logoMark from "@dar-khadija/ui/brand/logo-mark-transparent.png";
import { useTranslations } from "next-intl";
import Image from "next/image";

/** The logo and the dashboard's name. */
export function Brand({ withStoreName = false }: { withStoreName?: boolean }) {
  const t = useTranslations("dashboard");
  const { t: ui } = useLocale();

  return (
    <div className="flex items-center gap-3">
      <Image src={logoMark} alt="" width={29} height={40} className="h-10 w-8 object-contain" />
      <div className="flex flex-col">
        {withStoreName && (
          <span className="font-display text-title-lg leading-7 font-bold text-ink-heading">
            {ui("brandName")}
          </span>
        )}
        <span className="text-body-sm font-medium text-ink-muted">{t("name")}</span>
      </div>
    </div>
  );
}
