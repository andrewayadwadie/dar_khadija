import { isLocale } from "@dar-khadija/i18n";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

/** Holds the place of the real home page, which arrives with 005. */
export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "storefront.home" });

  return (
    <section className="mx-auto max-w-max px-4 py-8 md:px-6">
      <div className="flex min-h-105 flex-col justify-center gap-5 rounded-xl bg-surface-brand px-6 py-16 md:px-14">
        <h1 className="font-display text-display-lg text-ink-heading md:text-display-xl">
          {t("title")}
        </h1>
        <p className="max-w-115 text-body-lg">{t("lead")}</p>
      </div>
    </section>
  );
}
