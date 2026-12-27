"use client";

import { useReducedMotionSafe } from "@dar-khadija/motion";
import { Button, Skeleton, Toast, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import {
  type ComponentType,
  lazy,
  type MouseEvent,
  Suspense,
  useCallback,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { type Flight, FlyToBag, flightFrom } from "@/components/FlyToBag";
import { useAddToCart } from "@/lib/shop/ShopProvider";
import type { AddOutcome } from "@/lib/shop/shopStore";
import { isSoldOut, MAX_PER_LINE, sellable } from "@/lib/variants";
import type { NotifyMeProps } from "./NotifyMe";
import { useProductSelection } from "./selection";
import { StickyAddBar, type StickyPrice } from "./StickyAddBar";

/** Only a product with something sold out loads its code, after the page (`next/dynamic` would cost more than it saves). */
const NotifyMe = lazy<ComponentType<NotifyMeProps>>(() =>
  import("./NotifyMe").then(
    ({ NotifyMe }) => ({ default: NotifyMe }),
    () => ({ default: SoldOut }),
  ),
);

/** What there is to say when that code could not be loaded. */
function SoldOut({ soldOut }: NotifyMeProps) {
  const t = useTranslations("storefront.product.stock");
  return (
    soldOut && (
      <Button block size="lg" disabled>
        {t("soldOut")}
      </Button>
    )
  );
}

const never = () => () => {};

type Problem = Exclude<AddOutcome, "added"> | "soldOut";

/**
 * The page's one primary button (US1), with "Buy now" (011) under it. The bag changes only after the server has put the pieces in
 * it; then the count goes up, a screen reader hears "أُضيفت إلى الحقيبة" and the picture flies to the
 * bag. A refusal or a network failure leaves the bag as it was and says why, never how many are left.
 * With `price`, the phone's sticky bar (US7) repeats the same button once this one has scrolled away.
 * For a sold-out choice "Notify me" (016) takes the place of both.
 */
export function AddToBag({ name, price }: { name: string; price?: StickyPrice }) {
  const t = useTranslations("storefront.product");
  const shared = useTranslations("storefront.quickAdd");
  const { num, lang } = useLocale();
  const router = useRouter();
  const reduced = useReducedMotionSafe();
  const add = useAddToCart();
  const { productId, colors, rows, selection, variant, quantity, askFor, refreshAvailability } =
    useProductSelection();
  const soldOut = isSoldOut(rows, selection);
  const isBrowser = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  /** Once something was sold out, what "Notify me" has to say stays, also about a size that is back. */
  const [canWait, setCanWait] = useState(soldOut);
  if (!canWait && (soldOut || (isBrowser && !rows.every(sellable)))) setCanWait(true);

  const pending = useRef(false);
  /** The button that waits for the server. */
  const [busy, setBusy] = useState<"add" | "buy">();
  const [isLeaving, startLeaving] = useTransition();
  const [removed, setRemoved] = useState(false);
  const [added, setAdded] = useState(0);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const finishFlight = useCallback(() => setFlight(null), []);
  const main = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState<HTMLElement | null>(null);
  /** Where she pressed a button that may go. What comes in its place takes the focus, unless she has moved on. */
  const pressed = useRef<Element | null>(null);
  const leave = useCallback((part: Element | null) => void (pressed.current = part), []);
  const settle = useCallback(() => {
    const at = document.activeElement;
    if (at === document.body || at?.closest("dialog:not([open])"))
      pressed.current?.querySelector<HTMLElement>("p, button")?.focus();
    pressed.current = null;
  }, []);
  /** Taken off the shop, or without anything to choose from. */
  const isOff = removed || rows.length === 0;

  /** Her choice stays when it has just sold out, and the button becomes "Notify me". */
  async function handleRefusal(rejectedVariantId: number, button: Element) {
    leave(button.closest("[data-buy]") ?? main.current);
    const refreshed = await refreshAvailability?.();
    if (refreshed && !refreshed.some((row) => row.id === rejectedVariantId && sellable(row)))
      setProblem("soldOut");
    else leave(null);
  }

  /** "Buy now" goes on to the checkout with at least her quantity, so going back and pressing again adds nothing. */
  async function addToBag(intent: "add" | "buy", { currentTarget }: MouseEvent) {
    const atLeast = intent === "buy";
    if (pending.current || isOff) return;
    if (!variant) {
      askFor(colors.length > 0 && selection.colorId === null ? "color" : "size");
      return;
    }
    pending.current = true;
    setBusy(intent);
    setProblem(null);
    try {
      const outcome = await add({ productId, variantId: variant.id, quantity, atLeast });
      if (outcome !== "added") {
        setProblem(outcome);
        if (outcome === "gone") setRemoved(true);
        if (outcome === "refused") await handleRefusal(variant.id, currentTarget);
        return;
      }
      if (atLeast) {
        startLeaving(() => router.push(`/${lang}/checkout`));
        return;
      }
      setAdded((count) => count + 1);
      if (!reduced)
        setFlight(flightFrom(document.querySelector<HTMLImageElement>("[data-product-cover]")));
    } finally {
      pending.current = false;
      setBusy(undefined);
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
  const button = (size: "md" | "lg") =>
    !soldOut && (
      <Button
        block
        size={size}
        iconStart={rows.length > 0 ? "bag" : undefined}
        disabled={isOff}
        loading={busy === "add"}
        onClick={(event) => void addToBag("add", event)}
      >
        {rows.length > 0 ? t("add.addToBag") : t("stock.soldOut")}
      </Button>
    );

  return (
    <div className="grid gap-3">
      <div ref={main} data-buy className="grid gap-3">
        {button("lg")}
        {canWait && (
          <Suspense fallback={soldOut && <Skeleton className="h-30 rounded-lg" />}>
            <NotifyMe name={name} soldOut={soldOut} bar={bar} onLeave={leave} onSettled={settle} />
          </Suspense>
        )}
      </div>
      {!soldOut && (
        <Button
          block
          size="lg"
          variant="secondary"
          disabled={isOff}
          loading={busy === "buy" || isLeaving}
          onClick={(event) => void addToBag("buy", event)}
        >
          {t("add.buyNow")}
        </Button>
      )}
      {price && (
        <StickyAddBar target={main} price={price}>
          <div ref={setBar} data-buy>
            {button("md")}
          </div>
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
