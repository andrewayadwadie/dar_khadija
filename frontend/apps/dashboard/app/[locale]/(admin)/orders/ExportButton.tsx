"use client";

import { useApi } from "@dar-khadija/api-client";
import { Button } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useToast } from "@/components/ToastProvider";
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
      { onSuccess: downloadCsv, onError: (error) => toast("danger", toText(error)) },
    );
  }

  return (
    <Button variant="outline" loading={create.isPending} onClick={download}>
      {t("export")}
    </Button>
  );
}

function downloadCsv(csv: string) {
  // Response.text() decodes away the UTF-8 preamble. Excel needs it in the file.
  const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "dar-khadija-orders.csv";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
