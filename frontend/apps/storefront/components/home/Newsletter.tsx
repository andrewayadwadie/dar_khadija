import { getTranslations } from "next-intl/server";
import { HomeSection, HomeText, HomeTitle } from "./HomeSection";
import { NewsletterForm } from "./NewsletterForm";
import { newsletterLayout } from "./layout";
import type { SectionProps } from "./section-props";

export async function Newsletter({ section, first, locale }: SectionProps) {
  const t = await getTranslations({ locale, namespace: "storefront.newsletter" });
  return (
    <HomeSection first={first} className={newsletterLayout}>
      <div className="grid min-w-0 content-center gap-2">
        <HomeTitle first={first} title={section.title || t("title")} />
        <HomeText first={first}>{section.subtitle}</HomeText>
        <p id="newsletter-consent" className="text-body">
          {t("consent")}
        </p>
      </div>
      <NewsletterForm
        locale={locale}
        consentId="newsletter-consent"
        labels={{
          title: t("title"),
          phone: t("phone"),
          submit: t("submit"),
          invalid: t("invalid"),
          rateLimited: t("rateLimited"),
          thanks: t("thanks"),
          failed: t("failed"),
        }}
      />
    </HomeSection>
  );
}
