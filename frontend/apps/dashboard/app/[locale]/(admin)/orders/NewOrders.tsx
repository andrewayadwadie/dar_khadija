"use client";

import { Alert, Button } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";

export const ordersCountsOptions = {
  refetchInterval: 20_000,
  refetchIntervalInBackground: false,
};

/** Holds the first count until she chooses to refresh the list. */
export function OrdersNotice({
  newestId,
  onRefresh,
}: {
  newestId: number;
  onRefresh: () => Promise<boolean>;
}) {
  const [seenId, setSeenId] = useState(newestId);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    setBusy(true);
    try {
      if (await onRefresh()) setSeenId(newestId);
    } finally {
      setBusy(false);
    }
  }

  return <NewOrders newestId={newestId} seenId={seenId} onRefresh={refresh} busy={busy} />;
}

export function NewOrders({
  newestId,
  seenId,
  onRefresh,
  busy = false,
}: {
  newestId: number;
  seenId: number;
  onRefresh: () => void;
  busy?: boolean;
}) {
  const t = useTranslations("dashboard.orders");
  if (newestId <= seenId) return null;
  return (
    <Alert
      tone="info"
      className="items-center! py-3!"
      action={
        <Button variant="outline" size="sm" loading={busy} onClick={onRefresh}>
          {t("showNew")}
        </Button>
      }
    >
      {t("newOrders")}
    </Alert>
  );
}
