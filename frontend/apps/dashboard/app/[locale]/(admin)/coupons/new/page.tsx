import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { NewCoupon } from "../CouponEditor";

export const generateMetadata = titled((t) => `${t.coupons.new} | ${t.coupons.title}`);

export default async function NewCouponPage({ params }: PageProps<"/[locale]/coupons/new">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return (
    <Main>
      {/* What to copy is in the address, which is only known in the browser. */}
      <Suspense>
        <NewCoupon />
      </Suspense>
    </Main>
  );
}
