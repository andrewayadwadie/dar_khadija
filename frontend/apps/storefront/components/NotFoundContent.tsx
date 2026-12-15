import type { Locale } from "@dar-khadija/i18n";
import { Button } from "@dar-khadija/ui";
import logoMark from "@dar-khadija/ui/brand/logo-mark-transparent.png";
import { getTranslations } from "next-intl/server";
import Image from "next/image";

export async function NotFoundContent({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: "storefront.notFound" });

  return (
    <section className="mx-auto flex max-w-max flex-col items-center gap-4 px-4 py-16 text-center md:px-6 md:py-24">
      <Image src={logoMark} alt="" width={69} height={96} className="h-24 w-auto" />
      <p className="text-overline text-accent-text">{t("code")}</p>
      <h1 className="font-display text-heading-1 text-ink-heading md:text-display-lg">
        {t("title")}
      </h1>
      <p className="max-w-130 text-body-lg text-ink-muted">{t("lead")}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button size="lg" href={`/${locale}`}>
          {t("home")}
        </Button>
        <Button size="lg" variant="outline" href={`/${locale}/c/new`}>
          {t("shop")}
        </Button>
      </div>
    </section>
  );
}
