import { formatNumber, type Locale } from "@dar-khadija/i18n";
import { AnnouncementBar, Footer, Header } from "@dar-khadija/ui";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";

/** Announcement bar, header, main and footer. The categories come from the API in 004. */
export async function Shell({ locale, children }: { locale: Locale; children: ReactNode }) {
  const t = await getTranslations({ locale, namespace: "storefront" });
  const to = (path: string) => `/${locale}${path}`;

  const categories = [
    { label: t("nav.dresses"), href: to("/c/dresses") },
    { label: t("nav.abayas"), href: to("/c/abayas") },
    { label: t("nav.bags"), href: to("/c/bags") },
    { label: t("nav.shoes"), href: to("/c/shoes") },
  ];
  const sale = { label: t("nav.sale"), href: to("/c/sale") };
  const year = formatNumber(new Date().getFullYear(), locale, { useGrouping: false });

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#content"
        className="sr-only z-toast rounded-pill bg-surface-raised px-5 py-3 font-semibold text-ink focus:not-sr-only focus:fixed focus:start-4 focus:top-4"
      >
        {t("skipToContent")}
      </a>
      <AnnouncementBar>{t("announcement")}</AnnouncementBar>
      <Header
        homeHref={to("")}
        nav={[
          { label: t("nav.home"), href: to("") },
          ...categories,
          { label: t("nav.accessories"), href: to("/c/accessories") },
          { label: t("nav.new"), href: to("/c/new") },
          { ...sale, sale: true },
        ]}
        menuLinks={[{ label: t("nav.orders"), href: to("/account/orders"), icon: "bag" }]}
        searchHref={to("/search")}
        accountHref={to("/account")}
        wishHref={to("/favorites")}
        cartHref={to("/cart")}
      />
      <main id="content" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <Footer
        columns={[
          { title: t("footer.shop"), links: [...categories, sale] },
          {
            title: t("footer.help"),
            links: [
              { label: t("footer.delivery"), href: to("/policies/delivery") },
              { label: t("footer.returns"), href: to("/policies/returns") },
              { label: t("footer.trackOrder"), href: to("/account/orders") },
            ],
          },
          {
            title: t("footer.brand"),
            links: [
              { label: t("footer.about"), href: to("/about") },
              { label: t("footer.contact"), href: to("/contact") },
              { label: t("footer.privacy"), href: to("/policies/privacy") },
              { label: t("footer.terms"), href: to("/policies/terms") },
            ],
          },
        ]}
        legal={t("footer.legal", { year })}
      />
    </div>
  );
}
