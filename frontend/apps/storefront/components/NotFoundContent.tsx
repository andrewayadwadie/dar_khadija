import type { Locale } from "@dar-khadija/i18n";
import { Button } from "@dar-khadija/ui";
import logoMark from "@dar-khadija/ui/brand/logo-mark-transparent.png";
import { getTranslations } from "next-intl/server";
import Image from "next/image";
import type { ReactNode } from "react";

/** The 404 page. A section can give its own title and lead, and more ways on under the buttons. */
export async function NotFoundContent({
  locale,
  title,
  lead,
  children,
}: {
  locale: Locale;
  title?: string;
  lead?: string;
  children?: ReactNode;
}) {
  const t = await getTranslations({ locale, namespace: "storefront.notFound" });

  return (
    <section className="mx-auto flex max-w-max flex-col items-center gap-4 px-4 py-16 text-center md:px-6 md:py-24">
      <Image src={logoMark} alt="" width={69} height={96} className="h-24 w-auto" />
      <p className="text-overline text-accent-text">{t("code")}</p>
      <h1 className="font-display text-heading-1 text-ink-heading md:text-display-lg">
        {title ?? t("title")}
      </h1>
      <p className="max-w-130 text-body-lg text-ink-muted">{lead ?? t("lead")}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button size="lg" href={`/${locale}`}>
          {t("home")}
        </Button>
        <Button size="lg" variant="outline" href={`/${locale}/new`}>
          {t("shop")}
        </Button>
      </div>
      {children}
    </section>
  );
}
