"use client";

import { useApi } from "@dar-khadija/api-client";
import { Button, Skeleton, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { LoadError } from "@/components/PageGuard";
import { PageHeader } from "@/components/PageHeader";
import { errorCode } from "@/lib/use-error-text";
import { CouponForm } from "./CouponForm";
import { COUPON } from "./coupons";

/** A coupon to change, or as `copy` the start of a new one. */
export function CouponEditor({ id, copy }: { id: number; copy?: boolean }) {
  const t = useTranslations("dashboard.common");
  const coupon = useApi().useQuery("get", COUPON, { params: { path: { id } } });

  if (errorCode(coupon.error) === "COUPON_NOT_FOUND") return <CouponNotFound />;
  // A copy is filled in once, so it waits for what is saved now.
  if (coupon.data && (!copy || coupon.isFetchedAfterMount))
    return copy ? <CouponForm copyOf={coupon.data} /> : <CouponForm saved={coupon.data} />;
  if (coupon.isError) return <LoadError onRetry={() => void coupon.refetch()} />;
  return (
    <div role="status" aria-label={t("loading")} className="grid gap-6">
      <Skeleton className="h-24 rounded-lg!" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Skeleton className="h-200 rounded-lg!" />
        <Skeleton className="h-48 rounded-lg!" />
      </div>
    </div>
  );
}

/** An empty form, or with `?from=7` a copy of coupon 7. */
export function NewCoupon() {
  const from = useSearchParams().get("from") ?? "";
  return /^[1-9]\d{0,8}$/.test(from) ? (
    <CouponEditor key={from} id={Number(from)} copy />
  ) : (
    <CouponForm />
  );
}

export function CouponNotFound() {
  const t = useTranslations("dashboard.coupons.form");
  const { lang } = useLocale();
  return (
    <div className="grid gap-4">
      <PageHeader title={t("notFound")} />
      <Button variant="outline" href={`/${lang}/coupons`} className="justify-self-start">
        {t("back")}
      </Button>
    </div>
  );
}
