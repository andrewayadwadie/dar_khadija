import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { CouponReport } from "./CouponReport";

/** The coupon's name is only known in the browser, which asks the API with her session. */
export const generateMetadata = titled((t) => `${t.coupons.report.crumb} | ${t.coupons.title}`);

export default async function CouponReportPage({
  params,
}: PageProps<"/[locale]/coupons/[id]/report">) {
  const { locale, id } = await params;
  const couponId = Number(id);
  if (!isLocale(locale) || !Number.isInteger(couponId) || couponId <= 0) notFound();
  setRequestLocale(locale);

  return (
    <Main>
      {/* The pages of the tables are in the address, which is only known in the browser. */}
      <Suspense>
        <CouponReport key={couponId} id={couponId} />
      </Suspense>
    </Main>
  );
}
