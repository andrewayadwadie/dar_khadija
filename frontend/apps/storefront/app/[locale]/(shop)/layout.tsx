import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { PageViews } from "@/components/PageViews";
import { ShopFrame } from "@/components/ShopFrame";

export default async function ShopLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return (
    <ShopFrame locale={locale}>
      {/* Not in the frame itself: an address that no page has may hold anything, so it is not counted. */}
      <PageViews />
      {children}
    </ShopFrame>
  );
}
