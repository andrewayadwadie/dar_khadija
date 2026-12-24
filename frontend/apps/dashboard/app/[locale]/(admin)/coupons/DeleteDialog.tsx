"use client";

import { useApi } from "@dar-khadija/api-client";
import { Button, Modal, Skeleton } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { FormError } from "@/components/FormError";
import { LoadError } from "@/components/PageGuard";
import { useToast } from "@/components/ToastProvider";
import type { OpenDialog } from "@/lib/use-dialog-state";
import { COUPON, type CouponRow, useRefreshCoupons } from "./coupons";

/**
 * Says before she confirms whether the coupon goes or is archived. A coupon that only a cancelled order has
 * counts no use in the list and is archived all the same, so the coupon itself is asked.
 */
export function DeleteDialog({ coupon, dialog }: { coupon: CouponRow; dialog: OpenDialog }) {
  const t = useTranslations("dashboard.coupons.remove");
  const tCommon = useTranslations("dashboard.common");
  const { id, name } = coupon;
  const params = { path: { id } };
  const api = useApi();
  const toast = useToast();
  const refresh = useRefreshCoupons();
  const current = api.useQuery("get", COUPON, { params }, { staleTime: 0 });
  const remove = api.useMutation("delete", COUPON);
  // What an earlier visit knew may be old: an order can have come since.
  const isUsed = current.isFetchedAfterMount ? current.data?.isUsed : undefined;

  const confirm = () =>
    remove.mutate(
      { params },
      {
        onSuccess: ({ result }) => {
          toast("success", t(result, { name }));
          dialog.close();
          void refresh();
        },
      },
    );

  return (
    <Modal
      open={dialog.open}
      onClose={dialog.close}
      title={t("title", { name })}
      footer={
        <>
          <Button disabled={isUsed === undefined} loading={remove.isPending} onClick={confirm}>
            {t(isUsed ? "archive" : "delete")}
          </Button>
          <Button variant="ghost" onClick={dialog.close}>
            {tCommon("cancel")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4">
        {isUsed !== undefined ? (
          <p className="text-body text-ink">{t(isUsed ? "used" : "unused")}</p>
        ) : current.isError ? (
          <LoadError onRetry={() => void current.refetch()} />
        ) : (
          <div role="status" aria-label={tCommon("loading")}>
            <Skeleton className="h-12" />
          </div>
        )}
        <FormError error={remove.error} />
      </div>
    </Modal>
  );
}
