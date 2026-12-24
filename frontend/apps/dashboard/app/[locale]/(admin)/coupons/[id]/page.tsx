import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { CouponEditor } from "../CouponEditor";

/** The coupon's name is only known in the browser, which asks the API with her session. */
export const generateMetadata = titled((t) => t.coupons.title);

export default async function CouponPage({ params }: PageProps<"/[locale]/coupons/[id]">) {
  const { locale, id } = await params;
  const couponId = Number(id);
  if (!isLocale(locale) || !Number.isInteger(couponId) || couponId <= 0) notFound();
  setRequestLocale(locale);

  return (
    <Main>
      <CouponEditor key={couponId} id={couponId} />
    </Main>
  );
}
