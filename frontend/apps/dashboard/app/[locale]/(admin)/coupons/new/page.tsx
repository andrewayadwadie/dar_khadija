import { isLocale } from "@dar-khadija/i18n";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Main } from "@/components/Page";
import { titled } from "@/lib/metadata";
import { CouponForm } from "../CouponForm";

export const generateMetadata = titled((t) => `${t.coupons.new} | ${t.coupons.title}`);

export default async function NewCouponPage({ params }: PageProps<"/[locale]/coupons/new">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);

  return (
    <Main>
      <CouponForm />
    </Main>
  );
}
