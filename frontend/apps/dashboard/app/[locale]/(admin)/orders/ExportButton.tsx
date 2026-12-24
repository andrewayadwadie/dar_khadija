"use client";

import { useApi } from "@dar-khadija/api-client";
import { Button } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useToast } from "@/components/ToastProvider";
import { downloadCsv } from "@/lib/download-csv";
import { useErrorText } from "@/lib/use-error-text";
import type { Filters } from "./filters";

export function ExportButton({ filters, q }: { filters: Filters; q: string }) {
  const t = useTranslations("dashboard.orders");
  const toText = useErrorText();
  const toast = useToast();
  const create = useApi().useMutation("post", "/api/v1/admin/orders/export");

  function download() {
    const { status, late, from, to, governorateId } = filters;
    create.mutate(
      { body: { status, late, from, to, governorateId, q: q || undefined }, parseAs: "text" },
      {
        onSuccess: (csv) => downloadCsv(csv, "orders"),
        onError: (error) => toast("danger", toText(error)),
      },
    );
  }

  return (
    <Button variant="outline" loading={create.isPending} onClick={download}>
      {t("export")}
    </Button>
  );
}
