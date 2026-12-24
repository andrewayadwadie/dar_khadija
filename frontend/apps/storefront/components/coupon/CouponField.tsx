import { BidiText, type Locale } from "@dar-khadija/i18n";
import { Button, Chip, Icon, TextField } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { type SubmitEvent, useEffect, useRef, useState } from "react";
import type { CartCoupon, CouponRefusal } from "@/lib/shop/shopStore";
import { useCouponText } from "./useCouponText";

interface CouponFieldProps {
  /** The code in the bag, applied or waiting. */
  coupon?: CartCoupon | null;
  /** A change is on its way: Apply waits for it. */
  busy: boolean;
  /** Undefined once the code is in the bag, otherwise why it is not. */
  onApply: (code: string) => Promise<CouponRefusal | undefined>;
  /** True once the code is gone. */
  onRemove: () => Promise<boolean>;
  locale: Locale;
}

/**
 * Her discount code (012, US2): a text button, the field it opens, or the code that is in the bag. What she types
 * stays here, because the bag is read again whenever she comes back to the page.
 */
export function CouponField({ coupon, busy, onApply, onRemove, locale }: CouponFieldProps) {
  const t = useTranslations("storefront.cart.coupon");
  const describe = useCouponText(locale);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  /** Counted, so the same refusal is announced again. */
  const [refusal, setRefusal] = useState<{ text: string; count: number }>();
  const [removed, setRemoved] = useState<string>();
  const root = useRef<HTMLDivElement>(null);

  /** What she pressed makes way for something else, which takes the focus, unless she has moved on. */
  const moveFocus = useRef(false);
  const shown = coupon?.code ?? (open ? "field" : "opener");
  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    if (document.activeElement === document.body)
      root.current?.querySelector<HTMLElement>("[data-coupon-focus]")?.focus();
  }, [shown]);

  async function apply(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!typed.trim()) {
      root.current?.querySelector("input")?.focus();
      return;
    }
    moveFocus.current = true;
    const refused = await onApply(typed);
    // Otherwise the field stays until the bag arrives with the code, so nothing else shows in between.
    if (!refused) return;
    moveFocus.current = false;
    setRefusal((last) => ({ text: describe(refused), count: (last?.count ?? 0) + 1 }));
  }

  async function remove(code: string) {
    // Behind the chip the field goes back to how it was.
    setOpen(false);
    setTyped("");
    setRefusal(undefined);
    moveFocus.current = true;
    if (await onRemove()) setRemoved(code);
    else moveFocus.current = false;
  }

  const waiting = coupon?.problem ? describe({ ...coupon, problem: coupon.problem }) : undefined;
  let said = removed && t("removed", { code: removed });
  if (coupon) said = waiting ?? t("applied", { code: coupon.code });
  else if (open && refusal) said = refusal.text;

  let content;
  if (coupon) {
    content = (
      <div
        data-coupon-focus
        tabIndex={-1}
        className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xs transition-[opacity,translate] duration-base ease-out starting:opacity-0 motion-safe:starting:translate-y-2"
      >
        <Chip
          className="max-w-full"
          removeLabel={t("remove", { code: coupon.code })}
          onRemove={() => void remove(coupon.code)}
        >
          <bdi dir="ltr" className="truncate">
            {coupon.code}
          </bdi>
        </Chip>
        {coupon.title && (
          <span className="text-body-sm text-ink-muted">
            <BidiText>{coupon.title}</BidiText>
          </span>
        )}
      </div>
    );
  } else if (open) {
    content = (
      <form
        onSubmit={(event) => void apply(event)}
        className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2"
      >
        <TextField
          data-coupon-focus
          name="coupon"
          dir="ltr"
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          label={t("label")}
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          error={refusal?.text}
        />
        <Button type="submit" variant="secondary" loading={busy} className="mt-6.5 min-h-12">
          {t("apply")}
        </Button>
      </form>
    );
  } else {
    content = (
      <Button
        data-coupon-focus
        variant="link"
        className="justify-self-start"
        onClick={() => {
          moveFocus.current = true;
          setOpen(true);
        }}
      >
        {t("open")}
      </Button>
    );
  }

  return (
    <div
      ref={root}
      data-code={shown === "opener" ? undefined : ""}
      className="grid grid-cols-1 gap-2"
    >
      {content}
      {/* The field shows its refusal itself; here it is only said. */}
      <p
        role="status"
        className={waiting ? "flex items-center gap-1 text-body-sm text-warning" : "sr-only"}
      >
        {waiting && <Icon name="alert" size={16} />}
        <span key={refusal?.count}>{said}</span>
      </p>
      {coupon?.checkedAtCheckout && !waiting && (
        <p className="text-body-sm text-ink-muted">{t("checkedAtCheckout")}</p>
      )}
    </div>
  );
}
