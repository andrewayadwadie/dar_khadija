import { BreadcrumbJsonLd } from "@/lib/seo/jsonld";
import { isLocale } from "@dar-khadija/i18n";
import { RevealWords, SectionTransition } from "@dar-khadija/motion";
import { cx } from "@dar-khadija/ui";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { getPublicSettings } from "@/lib/api";
import { createListingMetadata } from "@/lib/metadata";
import { ContactDetails, hasContactDetails } from "./_components/ContactDetails";
import { ContactForm } from "./_components/ContactForm";
import { turnstileSiteKey } from "./siteKey";

type Props = PageProps<"/[locale]/contact">;

/** REFRESH_SECONDS in lib/api.ts. Next.js reads only a number written here. */
export const revalidate = 25;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "storefront.contact" });
  return createListingMetadata(locale, {
    title: t("title"),
    description: t("description"),
    path: "/contact",
    page: 1,
  });
}

/** Every way to reach the shop, and the form (014 US1). */
export default async function ContactPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const [t, settings, { storefront }, home] = await Promise.all([
    getTranslations({ locale, namespace: "storefront.contact" }),
    getPublicSettings(locale),
    getMessages({ locale }),
    getTranslations({ locale, namespace: "storefront.nav" }),
  ]);
  const { greeting, whatsApp, form } = storefront.contact;
  const hasDetails = hasContactDetails(settings);

  return (
    // The footer starts below the screen, so it does not move when the confirmation takes the form's place.
    <div className="mx-auto grid min-h-dvh w-full max-w-max grid-cols-1 content-start gap-8 px-4 pt-8 pb-16 md:px-6 md:pt-12 lg:gap-12 lg:pb-24">
      <BreadcrumbJsonLd
        items={[
          { label: home("home"), href: `/${locale}` },
          { label: t("title"), href: `/${locale}/contact` },
        ]}
      />
      <header className="grid gap-3">
        <h1 className="font-display text-heading-1 wrap-anywhere text-ink-heading md:text-display-lg">
          <RevealWords>{t("title")}</RevealWords>
        </h1>
        <p className="max-w-140 text-body-lg text-ink">
          {t(settings.whatsApp ? "lead" : "leadFormOnly")}
        </p>
      </header>
      <div
        className={cx(
          "grid grid-cols-1 items-start gap-10",
          hasDetails ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-16" : "max-w-200",
        )}
      >
        {hasDetails && <ContactDetails settings={settings} />}
        {/* On phones the details stand above it, so it keeps the footer below the screen by itself. */}
        <SectionTransition className="min-w-0 max-lg:min-h-dvh">
          {/* Only this page needs these texts in the browser. */}
          <NextIntlClientProvider
            locale={locale}
            timeZone="Africa/Cairo"
            messages={{ storefront: { contact: { greeting, whatsApp, form } } }}
          >
            <ContactForm
              locale={locale}
              whatsApp={settings.whatsApp}
              siteKey={turnstileSiteKey()}
            />
          </NextIntlClientProvider>
        </SectionTransition>
      </div>
    </div>
  );
}
