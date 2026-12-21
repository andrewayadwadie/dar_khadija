"use client";

import { useReducedMotionSafe } from "@dar-khadija/motion";
import { Button, Toast } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useCallback, useRef, useState } from "react";
import { type Flight, FlyToBag, flightFrom } from "@/components/FlyToBag";
import { useAddToCart } from "@/lib/shop/ShopProvider";
import { useProductSelection } from "./selection";

type Problem = "refused" | "gone" | "failed";

/**
 * The page's one primary button (US1). The bag changes only after the server approves the line's new
 * total; then the count goes up, a screen reader hears "أُضيفت إلى الحقيبة" and the picture flies to the
 * bag. A refusal or a network failure leaves the bag as it was and says why, never how many are left.
 */
export function AddToBag() {
  const t = useTranslations("storefront.product");
  const reduced = useReducedMotionSafe();
  const add = useAddToCart();
  const { productId, colors, selection, variant, quantity, askFor } = useProductSelection();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(0);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const finishFlight = useCallback(() => setFlight(null), []);

  async function addToBag() {
    if (pending.current) return;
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
    gone: t("stock.noLongerAvailable"),
    failed: t("add.failed"),
  } satisfies Record<Problem, string>;

  return (
    <div className="grid gap-3">
      <Button block size="lg" iconStart="bag" loading={busy} onClick={() => void addToBag()}>
        {t("add.addToBag")}
      </Button>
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
