import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { CouponList } from "./CouponList";

export const generateMetadata = titled((t) => t.coupons.title);

export default async function CouponsPage({ params }: PageProps<"/[locale]/coupons">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return (
    <Main>
      {/* The filters are in the address, which is only known in the browser. */}
      <Suspense>
        <CouponList />
      </Suspense>
    </Main>
  );
}
