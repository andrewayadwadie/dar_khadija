"use client";

import type { Locale } from "@dar-khadija/i18n";
import { Button, cx, Toast, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { CartLine, CartProblem } from "@/lib/shop/shopStore";
import { useCart } from "@/lib/shop/useCart";
import { MAX_PER_LINE } from "@/lib/variants";
import { CouponField } from "../coupon/CouponField";
import { EmptyState } from "../EmptyState";
import { CartLineRow } from "./CartLineRow";
import { CartSkeleton } from "./CartSkeleton";
import { CartTotals } from "./CartTotals";

export interface CartViewProps {
  locale: Locale;
  /** The page puts the totals beside the lines on wide screens; the drawer keeps them at its end. */
  layout: "drawer" | "page";
  /** False while the drawer is closed or closing: nothing is read then. */
  open?: boolean;
  /** Under the checkout button. */
  action?: ReactNode;
}

const messages = {
  refused: "refused",
  lineFull: "lineFull",
  gone: "gone",
  failed: "changeFailed",
} as const satisfies Record<CartProblem, string>;

/** Enough to fill the start of the screen; how many lines there are is not known yet. */
const SKELETON_LINES = 3;

/** The bag's content, the same in the drawer and on its page (009, US1). */
export function CartView({ locale, layout, open = true, action }: CartViewProps) {
  const t = useTranslations("storefront.cart");
  const { num } = useLocale(locale);
  const bag = useCart(locale, open);
  const { cart } = bag;
  const [removed, setRemoved] = useState("");
  const root = useRef<HTMLDivElement>(null);
  /** Where the focus goes once the removed line is gone: another line, or what the empty bag offers. */
  const focusNext = useRef<number | "empty" | null>(null);
  const page = layout === "page";
  /** Said once, about the bag as it opened: reading it again repeats nothing. */
  const [changed, setChanged] = useState<number>();
  if (cart && changed === undefined)
    setChanged(cart.lines.filter(({ warnings }) => warnings.length > 0).length);

  useEffect(() => {
    if (focusNext.current === null) return;
    const next =
      focusNext.current === "empty"
        ? root.current?.querySelector<HTMLElement>("[data-cart-empty] a")
        : root.current?.querySelector<HTMLElement>(`[data-line="${focusNext.current}"]`);
    if (!next) return;
    focusNext.current = null;
    next.focus();
  }, [cart]);

  async function remove(line: CartLine) {
    const lines = cart?.lines ?? [];
    const place = lines.indexOf(line);
    const row = root.current?.querySelector(`[data-line="${line.variantId}"]`);
    const neighbour = lines[place + 1] ?? lines[place - 1];
    if (!(await bag.remove(line))) return;
    setRemoved(t("removed", { name: line.name }));
    // Only if she is still there; she may have moved on while the server answered.
    const { activeElement } = document;
    if (row?.contains(activeElement) || activeElement === document.body)
      focusNext.current = neighbour?.variantId ?? "empty";
  }

  let content: ReactNode;
  if (bag.failed) {
    content = (
      <div role="alert" className="grid justify-items-start gap-3 py-4">
        <p>{t("failed")}</p>
        <Button variant="outline" onClick={bag.retry}>
          {t("retry")}
        </Button>
      </div>
    );
  } else if (!cart) {
    content = (
      <>
        <p role="status" className="sr-only">
          {t("loading")}
        </p>
        <CartSkeleton lines={SKELETON_LINES} />
      </>
    );
  } else if (cart.lines.length === 0) {
    content = (
      <EmptyState data-cart-empty icon="bag" title={t("empty")} lead={t("emptyLead")}>
        <Button href={`/${locale}/new`}>{t("browse")}</Button>
      </EmptyState>
    );
  } else {
    content = (
      <div
        className={
          page
            ? "grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-12"
            : "flex flex-1 flex-col"
        }
      >
        <section aria-labelledby="cart-products" className={cx(!page && "flex-1")}>
          <h2 id="cart-products" className="sr-only">
            {t("products")}
          </h2>
          <ul>
            {cart.lines.map((line) => (
              <li
                key={line.variantId}
                data-line={line.variantId}
                tabIndex={-1}
                className="rounded-xs"
              >
                <CartLineRow
                  line={line}
                  locale={locale}
                  quantity={bag.quantityOf(line)}
                  busy={bag.isRemoving(line)}
                  onQuantity={(quantity) => void bag.changeQuantity(line, quantity)}
                  onRemove={() => void remove(line)}
                />
              </li>
            ))}
          </ul>
        </section>
        <div
          className={
            page
              ? "lg:sticky lg:top-[calc(var(--header-height)+1.5rem)]"
              : cx(
                  "sticky bottom-0 z-2 -mx-5 bg-surface-raised px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))]",
                  // On a small phone the totals would cover the lines, soonest with a code in them: there they scroll along.
                  "[@media(max-height:30rem)]:static [@media(max-height:45rem)]:has-data-code:static",
                )
          }
        >
          <CartTotals
            cart={cart}
            busy={bag.settling}
            locale={locale}
            promo={
              <CouponField
                coupon={cart.coupon}
                busy={bag.settling}
                onApply={bag.applyCoupon}
                onRemove={bag.removeCoupon}
                locale={locale}
              />
            }
          >
            {cart.lines.some(({ available }) => available) ? (
              // Not while a change is on its way: the checkout would still show the old bag.
              <Button
                href={`/${locale}/checkout`}
                prefetch={false}
                size="lg"
                block
                loading={bag.settling}
              >
                {t("checkout")}
              </Button>
            ) : (
              <Button size="lg" block disabled>
                {t("checkout")}
              </Button>
            )}
            {action}
          </CartTotals>
        </div>
      </div>
    );
  }

  return (
    <div ref={root} className={cx(!page && "flex flex-1 flex-col")}>
      {content}
      <p role="status" className="sr-only">
        {changed ? t("changed", { count: changed, shown: num(changed) }) : ""}
      </p>
      <p role="status" className="sr-only">
        {removed}
      </p>
      <Toast tone="danger" open={bag.problem !== null} onClose={bag.dismissProblem}>
        {bag.problem && t(messages[bag.problem], { max: num(MAX_PER_LINE) })}
      </Toast>
    </div>
  );
}
