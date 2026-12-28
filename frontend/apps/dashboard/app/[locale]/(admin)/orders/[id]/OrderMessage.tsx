import { useApi } from "@dar-khadija/api-client";
import { formatShortDate, formatTime } from "@dar-khadija/i18n";
import { Alert, Badge, Button, Icon, useLocale } from "@dar-khadija/ui";
import { Phone } from "lucide-react";
import { useTranslations } from "next-intl";
import { useToast } from "@/components/ToastProvider";
import { errorCode, useErrorText } from "@/lib/use-error-text";
import type { Order, WriteResult } from "./order";

type Message = Order["notifications"][number];

export function messageFor(order: Order, entry: Order["history"][number]) {
  const type =
    entry.kind === "Placed" ? "Placed" : entry.kind === "StatusChanged" ? entry.toStatus : null;
  return order.notifications?.find((message) => message.type === type);
}

export function MessageWarning({ order }: { order: Order }) {
  const t = useTranslations("dashboard.orders");
  // History is chronological. A delivery report for an earlier step can be the last to arrive.
  const latest = order.history.map((entry) => messageFor(order, entry)).findLast(Boolean);
  if (latest?.state !== "Failed") return null;
  const step = latest.type === "Placed" ? t("events.Placed") : t(`statuses.${latest.type}`);
  return (
    <Alert tone="danger" title={t("message.warning", { step })}>
      {t("message.advice")}
    </Alert>
  );
}

export function OrderMessage({
  message,
  order,
  canWrite,
  saved,
  reload,
}: {
  message: Message;
  order: Order;
  canWrite: boolean;
} & WriteResult) {
  const t = useTranslations("dashboard.orders.message");
  const call = useTranslations("dashboard.messages.message");
  const { lang } = useLocale();
  const toast = useToast();
  const errorText = useErrorText();
  const resend = useApi().useMutation(
    "post",
    "/api/v1/admin/orders/{id}/notifications/{type}/resend",
  );
  const { type, state, at, failure, canResend } = message;
  const phone = order.customer?.phone;
  const tone = state === "Arrived" ? "success" : state === "Failed" ? "danger" : "neutral";

  function sendAgain() {
    resend.mutate(
      { params: { path: { id: order.id, type } } },
      {
        onSuccess: (changed) => {
          saved(changed);
          toast("success", t("queued"));
        },
        onError: async (error) => {
          if (errorCode(error).startsWith("NOTIFICATION_")) await reload();
          toast("danger", errorText(error));
        },
      },
    );
  }

  return (
    <div className="grid gap-2 text-body-sm" aria-live="polite">
      <div className="flex flex-wrap items-center gap-2">
        <span>{t("label")}</span>
        <Badge tone={tone}>{t(state)}</Badge>
        <time dateTime={at} className="text-caption text-ink-muted">
          {formatShortDate(at, lang)} {formatTime(at, lang)}
        </time>
      </div>
      {state === "Outdated" && <p className="text-ink-muted">{t("moved")}</p>}
      {state === "Failed" && failure && <p>{t(failure)}</p>}
      {canWrite && canResend && state === "Failed" && (
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="sm" loading={resend.isPending} onClick={sendAgain}>
            {t("resend")}
          </Button>
          {failure === "NoWhatsApp" && phone && (
            <a
              className="inline-flex min-h-11 items-center gap-2 text-accent-text underline underline-offset-4"
              href={`tel:${phone}`}
            >
              <Icon name={Phone} size={16} />
              {call("call")}
            </a>
          )}
        </div>
      )}
    </div>
  );
}
