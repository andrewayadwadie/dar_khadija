"use client";

import { ApiError, type components } from "@dar-khadija/api-client";
import { Alert, Button, cx, Icon, useLocale } from "@dar-khadija/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { type ComponentType, type MouseEvent, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useInTurn, useIsCustomer } from "@/lib/shop/ShopProvider";
import type { NotifyMeDialogProps } from "./NotifyMeDialog";
import { useProductSelection } from "./selection";

type AlertsView = components["schemas"]["AlertsView"];

/** The refusals that say something about this size, and the words for them. The rest is "failed". */
const refusals = { VARIANT_IN_STOCK: "inStock", ALERT_LIMIT: "limit", VARIANT_NOT_FOUND: "gone" };
type Problem = "inStock" | "limit" | "gone" | "failed";

const intoView = (element: HTMLElement | null) => element?.scrollIntoView?.({ block: "nearest" });

export interface NotifyMeProps {
  /** The name of the product. */
  name: string;
  /** Nothing that her choice still allows can be sold. Otherwise only what the last press came to is shown. */
  soldOut: boolean;
  /** Where the bar at the bottom of a phone repeats the button. */
  bar: Element | null;
  /** She pressed a button in this part of the page, which may make way for something else. */
  onLeave: (part: Element | null) => void;
  /** Gives the focus to what came in its place. */
  onSettled: () => void;
}

/**
 * Waiting for a sold-out choice (016 US2), in the place of "Add to bag" and "Buy now" and as high as they are. A
 * customer, and a guest who confirmed her number today, only tap; any other guest gets the dialog, whose code is
 * loaded then.
 */
export function NotifyMe({ name, soldOut, bar, onLeave, onSettled }: NotifyMeProps) {
  const { productId, colors, sizes, selection, variant, askFor, refreshAvailability } =
    useProductSelection();
  const { lang } = useLocale();
  const inTurn = useInTurn();
  const client = useQueryClient();
  const queryKey = ["back-in-stock", productId];
  const { data, isPending } = useQuery({
    queryKey,
    queryFn: () =>
      inTurn(async (api) => {
        const answer = await api.GET("/api/v1/back-in-stock", {
          params: { query: { productId } },
          cache: "no-store",
        });
        return answer.data ?? null;
      }),
  });
  const [busy, setBusy] = useState(false);
  /** What the last press came to, for the size it was about. */
  const [outcome, setOutcome] = useState<{ variantId: number; said: Problem | "cancelled" }>();
  const [dialog, setDialog] = useState<{
    Dialog: ComponentType<NotifyMeDialogProps>;
    variantId: number;
    /** Counts the openings, so that each starts afresh. */
    count: number;
    open: boolean;
  }>();

  const isWaiting = variant !== undefined && !!data?.variantIds.includes(variant.id);
  const said = outcome?.variantId === variant?.id ? outcome?.said : undefined;

  useEffect(onSettled, [isWaiting, soldOut, onSettled]);

  function keep(variantId: number, waits: boolean) {
    client.setQueryData<AlertsView | null>(queryKey, (known) => ({
      hasProvenPhone: true,
      variantIds: [
        ...(known?.variantIds ?? []).filter((id) => id !== variantId),
        ...(waits ? [variantId] : []),
      ],
    }));
  }

  async function refuse(variantId: number, error: unknown) {
    const code = error instanceof ApiError ? error.code : "";
    const problem = (refusals as Partial<Record<string, Problem>>)[code] ?? "failed";
    setOutcome({ variantId, said: problem });
    if (problem === "inStock") await refreshAvailability?.();
    else onLeave(null);
  }

  async function confirmNumber(variantId: number) {
    const { NotifyMeDialog } = await import("./NotifyMeDialog");
    setDialog((last) => ({
      Dialog: NotifyMeDialog,
      variantId,
      count: (last?.count ?? 0) + 1,
      open: true,
    }));
  }

  async function press(event: MouseEvent) {
    if (!variant) {
      askFor(colors.length > 0 && selection.colorId === null ? "color" : "size");
      return;
    }
    const { id: variantId } = variant;
    onLeave(event.currentTarget.closest("[data-buy]"));
    setOutcome(undefined);
    setBusy(true);
    try {
      if (isWaiting) {
        await inTurn((api) =>
          api.DELETE("/api/v1/back-in-stock/{variantId}", { params: { path: { variantId } } }),
        );
        keep(variantId, false);
        setOutcome({ variantId, said: "cancelled" });
      } else if (data?.hasProvenPhone === false) await confirmNumber(variantId);
      else {
        await inTurn((api) =>
          api.POST("/api/v1/back-in-stock", {
            body: { variantId, locale: lang === "ar" ? "Ar" : "En" },
          }),
        );
        keep(variantId, true);
      }
    } catch (error) {
      if (error instanceof ApiError && error.code === "PHONE_NOT_PROVEN") {
        client.setQueryData<AlertsView>(queryKey, { hasProvenPhone: false, variantIds: [] });
        await confirmNumber(variantId).catch((failure) => refuse(variantId, failure));
      } else await refuse(variantId, error);
    } finally {
      setBusy(false);
    }
  }

  const choice = [
    name,
    colors.find(({ id }) => id === selection.colorId)?.name,
    sizes.find(({ id }) => id === selection.sizeId)?.code,
  ].filter((part) => part !== undefined);

  const action = { isWaiting, busy, press };
  return (
    <>
      {soldOut && (
        <>
          <Action size="lg" {...action} />
          {/* As soon as it is known where the message goes. */}
          <Note isPending={isPending} hasProvenPhone={data?.hasProvenPhone} />
          {bar && createPortal(<Action size="md" {...action} />, bar)}
        </>
      )}
      <Outcome said={said} />
      {dialog && (
        <dialog.Dialog
          key={dialog.count}
          open={dialog.open}
          locale={lang}
          choice={choice}
          variantId={dialog.variantId}
          onClose={() => {
            // The browser also says so after a confirmed number closed it.
            if (!dialog.open) return;
            onLeave(null);
            setDialog({ ...dialog, open: false });
          }}
          onConfirmed={(refusal) => {
            setDialog({ ...dialog, open: false });
            keep(dialog.variantId, !refusal);
            if (refusal) void refuse(dialog.variantId, refusal);
          }}
        />
      )}
    </>
  );
}

/** The page's one primary button, or that she waits already. */
function Action({
  size,
  isWaiting,
  busy,
  press,
}: {
  size: "md" | "lg";
  isWaiting: boolean;
  busy: boolean;
  press: (event: MouseEvent) => Promise<void>;
}) {
  const t = useTranslations("storefront.product.notify");
  if (!isWaiting)
    return (
      <Button block size={size} loading={busy} onClick={(event) => void press(event)}>
        {t("button")}
      </Button>
    );

  const large = size === "lg";
  return (
    <div
      className={cx(
        "flex items-center rounded-pill bg-surface-brand pe-2 text-ink",
        large ? "min-h-13.5 gap-3 ps-5 text-body-sm" : "min-h-11.5 gap-1 ps-5 text-caption",
      )}
    >
      {large && <Icon name="check" />}
      <p tabIndex={-1} className="min-w-0 flex-1 outline-none">
        {t("waiting")}
      </p>
      <Button
        variant="ghost"
        size="sm"
        aria-label={t("cancelLabel")}
        loading={busy}
        onClick={(event) => void press(event)}
      >
        {t("cancel")}
      </Button>
    </div>
  );
}

/** Where the message goes. */
function Note({ isPending, hasProvenPhone }: { isPending: boolean; hasProvenPhone?: boolean }) {
  const t = useTranslations("storefront.product.notify");
  const isCustomer = useIsCustomer();
  return (
    <p className="grid min-h-13.5 place-items-center text-center text-body-sm text-ink-muted">
      {!isPending && t(isCustomer ? "toAccount" : hasProvenPhone ? "toConfirmed" : "noAccount")}
    </p>
  );
}

/** What the last press came to: a reason to see, or a word for screen readers. */
function Outcome({ said }: { said?: Problem | "cancelled" }) {
  const t = useTranslations("storefront.product");
  return (
    <>
      <p role="status" className="sr-only">
        {said === "cancelled" && t("notify.cancelled")}
      </p>
      {said && said !== "cancelled" && (
        <div ref={intoView}>
          <Alert tone={said === "inStock" ? "info" : "danger"}>
            {said === "gone" ? t("stock.noLongerAvailable") : t(`notify.${said}`)}
          </Alert>
        </div>
      )}
    </>
  );
}
