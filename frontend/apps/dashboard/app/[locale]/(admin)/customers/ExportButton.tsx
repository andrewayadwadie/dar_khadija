"use client";

import { useApi } from "@dar-khadija/api-client";
import { Alert, Button, Modal, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { downloadCsv } from "@/lib/download-csv";
import { type OpenDialog, useDialogState } from "@/lib/use-dialog-state";
import { errorCode, useErrorText } from "@/lib/use-error-text";
import { chosenBy, type Filters } from "./filters";

export interface ExportButtonProps {
  filters: Filters;
  /** What she looks for. It goes into the body of the request only. */
  q?: string;
  /** How many the list has, once it is known. */
  total?: number;
}

/** For the Owner: the customers of the list as a file, after a note on what they agreed to. */
export function ExportButton(props: ExportButtonProps) {
  const t = useTranslations("dashboard.customers.export");
  const dialog = useDialogState<"note">();
  return (
    <>
      <Button variant="outline" onClick={() => dialog.show("note")}>
        {t("button")}
      </Button>
      {dialog.subject && <ExportDialog key={dialog.visit} dialog={dialog} {...props} />}
    </>
  );
}

function ExportDialog({ dialog, filters, q, total }: ExportButtonProps & { dialog: OpenDialog }) {
  const t = useTranslations("dashboard.customers.export");
  const tCommon = useTranslations("dashboard.common");
  const { num } = useLocale();
  const errorText = useErrorText();
  const save = useApi().useMutation("post", "/api/v1/admin/customers/export");

  const download = () =>
    save.mutate(
      { body: { ...chosenBy(filters), q }, parseAs: "text" },
      {
        onSuccess: (csv) => {
          downloadCsv(csv, "customers");
          dialog.close();
        },
      },
    );

  return (
    <Modal
      open={dialog.open}
      onClose={dialog.close}
      title={t("title")}
      footer={
        <>
          <Button loading={save.isPending} onClick={download}>
            {t("download")}
          </Button>
          <Button variant="ghost" onClick={dialog.close}>
            {tCommon("cancel")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 text-body text-ink">
        <p>{t("text")}</p>
        {total !== undefined && (
          <p className="text-ink-muted">{t("count", { count: total, shown: num(total) })}</p>
        )}
        {save.error && (
          <Alert tone="danger">
            {errorCode(save.error) === "EXPORT_TOO_LARGE" ? t("tooLarge") : errorText(save.error)}
          </Alert>
        )}
      </div>
    </Modal>
  );
}
