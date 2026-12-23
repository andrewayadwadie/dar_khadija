"use client";

import { Alert, Button } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { errorCode, useErrorText } from "@/lib/use-error-text";

export const staleOrder = (error: unknown) => errorCode(error) === "CONCURRENCY_CONFLICT";

export function WriteError({ error, reload }: { error: unknown; reload: () => Promise<void> }) {
  const t = useTranslations("dashboard.orders");
  const errorText = useErrorText();
  if (!error) return null;
  const stale = staleOrder(error);
  return (
    <Alert
      tone="danger"
      action={
        stale && (
          <Button variant="outline" size="sm" onClick={() => void reload()}>
            {t("reload")}
          </Button>
        )
      }
    >
      {stale ? t("stale") : errorText(error)}
    </Alert>
  );
}
