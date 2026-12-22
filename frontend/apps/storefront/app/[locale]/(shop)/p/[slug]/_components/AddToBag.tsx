"use client";

import { useReducedMotionSafe } from "@dar-khadija/motion";
import { Button, Toast, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { type Flight, FlyToBag, flightFrom } from "@/components/FlyToBag";
import { useAddToCart } from "@/lib/shop/ShopProvider";
import type { AddOutcome } from "@/lib/shop/shopStore";
import { MAX_PER_LINE, sellable } from "@/lib/variants";
import { useProductSelection } from "./selection";
import { StickyAddBar, type StickyPrice } from "./StickyAddBar";

type Problem = Exclude<AddOutcome, "added"> | "soldOut";

/**
 * The page's one primary button (US1). The bag changes only after the server has put the pieces in
 * it; then the count goes up, a screen reader hears "أُضيفت إلى الحقيبة" and the picture flies to the
 * bag. A refusal or a network failure leaves the bag as it was and says why, never how many are left.
 * With `price`, the phone's sticky bar (US7) repeats the same button once this one has scrolled away.
 */
export function AddToBag({ price }: { price?: StickyPrice }) {
  const t = useTranslations("storefront.product");
  const shared = useTranslations("storefront.quickAdd");
  const { num } = useLocale();
  const reduced = useReducedMotionSafe();
  const add = useAddToCart();
  const choice = useProductSelection();
  const { productId, colors, rows, selection, variant, quantity, askFor, refreshAvailability } =
    choice;
  const latestChoice = useRef(choice);
  useEffect(() => {
    latestChoice.current = choice;
  }, [choice]);

  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [removed, setRemoved] = useState(false);
  const [added, setAdded] = useState(0);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const finishFlight = useCallback(() => setFlight(null), []);
  const main = useRef<HTMLDivElement>(null);
  const soldOut = !rows.some(sellable);

  async function handleRefusal(rejectedVariantId: number) {
    const refreshed = await refreshAvailability?.();
    if (!refreshed || refreshed.some((row) => row.id === rejectedVariantId && sellable(row)))
      return;

    setProblem("soldOut");
    const current = latestChoice.current;
    // Keep any selection made while the approval and refresh were in flight.
    if (
      current.selection.colorId !== selection.colorId ||
      current.selection.sizeId !== selection.sizeId
    ) {
      return;
    }

    const alternatives = refreshed.filter(sellable);
    if (alternatives.some((row) => row.colorId === selection.colorId)) {
      current.select({ ...selection, sizeId: null });
      current.askFor("size");
    } else if (alternatives.length > 0) {
      current.select({ colorId: null, sizeId: null });
      current.askFor("color");
    }
  }

  async function addToBag() {
    if (pending.current || removed || soldOut) return;
    if (!variant || variant.stock === "out") {
      askFor(colors.length > 0 && selection.colorId === null ? "color" : "size");
      return;
    }
    pending.current = true;
    setBusy(true);
    setProblem(null);
    try {
      const outcome = await add({ productId, variantId: variant.id, quantity });
      if (outcome !== "added") {
        setProblem(outcome);
        if (outcome === "gone") setRemoved(true);
        if (outcome === "refused") await handleRefusal(variant.id);
        return;
      }
      setAdded((count) => count + 1);
      if (!reduced)
        setFlight(flightFrom(document.querySelector<HTMLImageElement>("[data-product-cover]")));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const messages = {
    refused: t("add.refused"),
    lineFull: t("add.lineFull", { max: num(MAX_PER_LINE) }),
    full: shared("bagFull"),
    noCookies: shared("noCookies"),
    gone: t("stock.noLongerAvailable"),
    failed: t("add.failed"),
    soldOut: t("add.optionSoldOut"),
  } satisfies Record<Problem, string>;

  // One action, drawn twice: large here, medium in the sticky bar, where the price shares the row.
  const button = (size: "md" | "lg") => (
    <Button
      block
      size={size}
      iconStart={soldOut ? undefined : "bag"}
      disabled={removed || soldOut}
      loading={busy}
      onClick={() => void addToBag()}
    >
      {soldOut ? t("stock.soldOut") : t("add.addToBag")}
    </Button>
  );

  return (
    <div className="grid gap-3">
      <div ref={main}>{button("lg")}</div>
      {price && (
        <StickyAddBar target={main} price={price}>
          {button("md")}
        </StickyAddBar>
      )}
      <p role="status" aria-atomic="true" className="sr-only">
        {/* The key makes a second add announce again. */}
        {added > 0 && <span key={added}>{t("add.added")}</span>}
      </p>
      <Toast tone="danger" open={problem !== null} onClose={() => setProblem(null)}>
        {problem && messages[problem]}
      </Toast>
      {flight && !reduced && <FlyToBag flight={flight} finish={finishFlight} />}
    </div>
  );
}
