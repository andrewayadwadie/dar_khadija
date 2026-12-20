import { formatNumber, type Locale } from "@dar-khadija/i18n";
import { Reveal } from "@dar-khadija/motion";
import { AnnouncementBar, Footer, Header, SkipLink } from "@dar-khadija/ui";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { getPublicSettings } from "@/lib/api";
import { type PageKey, pagePath, policyKeys } from "@/lib/tags";
import { HomeSkeleton } from "./home/HomeSkeleton";
import { OrderOnWhatsApp } from "./OrderOnWhatsApp";

/** Announcement bar, header, main and footer. The categories come from the API in 004. */
export async function Shell({ locale, children }: { locale: Locale; children: ReactNode }) {
  const [t, settings] = await Promise.all([
    getTranslations({ locale, namespace: "storefront" }),
    getPublicSettings(locale),
  ]);
  const to = (path: string) => `/${locale}${path}`;

  const categories = [
    { label: t("nav.dresses"), href: to("/c/dresses") },
    { label: t("nav.abayas"), href: to("/c/abayas") },
    { label: t("nav.bags"), href: to("/c/bags") },
    { label: t("nav.shoes"), href: to("/c/shoes") },
  ];
  const sale = { label: t("nav.sale"), href: to("/c/sale") };
  /** A page that is not published would only lead to "not found". */
  const pages = (...keys: PageKey[]) =>
    keys
      .filter((key) => settings.publishedPages.includes(key))
      .map((key) => ({ label: t(`footer.${key}`), href: to(pagePath(key)) }));
  const policies = pages(...policyKeys);
  const year = formatNumber(new Date().getFullYear(), locale, { useGrouping: false });

  return (
    <div className="group/shop flex min-h-dvh flex-col">
      <SkipLink>{t("skipToContent")}</SkipLink>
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
        {/* A route-level loading.tsx streams the hero into hidden HTML that needs JS to reveal.
            Keep the first paint intact and show the skeleton only during navigation home. */}
        <div className="hidden group-has-[[data-home-pending]]/shop:block">
          <HomeSkeleton />
        </div>
        <div className="contents group-has-[[data-home-pending]]/shop:hidden">{children}</div>
      </main>
      <Reveal>
        <Footer
          columns={[
            {
              title: t("footer.shop"),
              links: [
                { label: t("footer.new"), href: to("/c/new") },
                { label: t("footer.bestSellers"), href: to("/best-sellers") },
                { label: t("footer.favorites"), href: to("/favorites") },
              ],
            },
            {
              title: t("footer.help"),
              links: [
                { label: t("footer.trackOrder"), href: to("/account/orders") },
                { label: t("footer.account"), href: to("/account") },
                ...pages("about"),
                { label: t("footer.contact"), href: to("/contact") },
              ],
            },
            ...(policies.length > 0 ? [{ title: t("footer.policies"), links: policies }] : []),
          ]}
          contact={settings}
          social={settings.socialLinks}
          tagline={t("footer.tagline")}
          legal={t("footer.legal", { year })}
        />
      </Reveal>
      {settings.whatsApp && <OrderOnWhatsApp phone={settings.whatsApp} />}
    </div>
  );
}
