import { formatNumber, type Locale } from "@dar-khadija/i18n";
import { Reveal } from "@dar-khadija/motion";
import { AnnouncementBar, Footer, SkipLink } from "@dar-khadija/ui";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { getCategories, getPublicSettings } from "@/lib/api";
import { type PageKey, pagePath, policyKeys } from "@/lib/tags";
import { HomeSkeleton } from "./home/HomeSkeleton";
import { ListingSkeleton } from "./listing/ListingSkeleton";
import { OrderOnWhatsApp } from "./OrderOnWhatsApp";
import { ShopHeader } from "./ShopHeader";
import { ShopWhatsApp } from "./ShopWhatsApp";

/** Announcement bar, header, main and footer. The categories and announcement come from the API. */
export async function Shell({ locale, children }: { locale: Locale; children: ReactNode }) {
  const [t, settings, tree] = await Promise.all([
    getTranslations({ locale, namespace: "storefront" }),
    getPublicSettings(locale),
    getCategories(locale),
  ]);
  const to = (path: string) => `/${locale}${path}`;

  const categoryLink = ({ name, slug }: { name: string; slug: string }) => ({
    label: name,
    href: to(`/c/${slug}`),
    listing: true,
  });
  const categories = tree.map((category) => ({
    ...categoryLink(category),
    category: true,
    children: category.children.map(categoryLink),
  }));
  const { announcement } = settings;
  const address = announcement?.link;
  const announcementHref =
    address?.startsWith("/") && !/^\/(ar|en)(?:[/?#]|$)/.test(address) ? to(address) : address;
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
      {announcement && (
        <AnnouncementBar href={announcementHref ?? undefined}>{announcement.text}</AnnouncementBar>
      )}
      <ShopHeader
        locale={locale}
        homeHref={to("")}
        nav={[
          { label: t("nav.home"), href: to("") },
          ...categories,
          { label: t("nav.new"), href: to("/new"), listing: true },
          { label: t("nav.sale"), href: to("/search?onSale=true"), sale: true, listing: true },
        ]}
        menuLinks={[{ label: t("nav.orders"), href: to("/account/orders"), icon: "bag" }]}
        searchHref={to("/search")}
        accountHref={to("/account")}
        signInLabel={t("nav.signIn")}
        wishHref={to("/favorites")}
        cartHref={to("/cart")}
      />
      <main id="content" tabIndex={-1} className="flex-1 outline-none">
        {/* A route-level loading.tsx streams the page into hidden HTML that needs JS to reveal.
            Keep the first paint intact and show a skeleton only while a header link opens. */}
        <div className="hidden group-has-[[data-home-pending]]/shop:block">
          <HomeSkeleton />
        </div>
        <div className="hidden group-has-[[data-listing-pending]]/shop:block">
          <ListingSkeleton locale={locale} />
        </div>
        <div className="contents group-has-[[data-home-pending]]/shop:hidden group-has-[[data-listing-pending]]/shop:hidden">
          <ShopWhatsApp phone={settings.whatsApp}>{children}</ShopWhatsApp>
        </div>
      </main>
      <Reveal>
        <Footer
          columns={[
            {
              title: t("footer.shop"),
              links: [
                { label: t("footer.new"), href: to("/new") },
                { label: t("footer.bestSellers"), href: to("/best-sellers") },
                { label: t("footer.reviews"), href: to("/reviews") },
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
      {settings.whatsApp && (
        <OrderOnWhatsApp phone={settings.whatsApp} greeting={t("contact.greeting")} />
      )}
    </div>
  );
}
