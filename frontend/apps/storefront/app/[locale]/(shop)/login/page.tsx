import { ApiProvider } from "@dar-khadija/api-client";
import { isLocale } from "@dar-khadija/i18n";
import { Reveal } from "@dar-khadija/motion";
import pattern from "@dar-khadija/ui/brand/pattern-background.png";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { LoginSteps } from "@/components/login/LoginSteps";
import { getPublicSettings } from "@/lib/api";

type Props = PageProps<"/[locale]/login">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getTranslations({ locale, namespace: "storefront.login" });
  return { title: t("phone.title"), robots: { index: false, follow: true } };
}

/** Signing in and registering (010). The frame is prebuilt; the steps are drawn in the browser. */
export default async function LoginPage({ params }: Props) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const [settings, { storefront }] = await Promise.all([
    getPublicSettings(locale),
    getMessages({ locale }),
  ]);
  const policies = (["terms", "privacy"] as const).filter((key) =>
    settings.publishedPages.includes(key),
  );

  return (
    <div
      className="min-h-dvh bg-surface-brand px-4 py-10 md:py-16"
      style={{ backgroundImage: `url(${pattern.src})` }}
    >
      <Reveal className="mx-auto max-w-narrow">
        <NextIntlClientProvider
          locale={locale}
          messages={{ storefront: { login: storefront.login } }}
        >
          {/* The session comes as cookies of the storefront's own address. */}
          <ApiProvider baseUrl="">
            <LoginSteps locale={locale} policies={policies} />
          </ApiProvider>
        </NextIntlClientProvider>
      </Reveal>
    </div>
  );
}
