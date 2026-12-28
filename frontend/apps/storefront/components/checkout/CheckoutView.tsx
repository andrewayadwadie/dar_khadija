"use client";

import { ApiError } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { Alert, Button, Icon, Skeleton, TextArea, whatsAppLink } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import {
  addedTo,
  inLanguage,
  useAddresses,
  useGovernorates,
  useKeepAddresses,
} from "@/lib/auth/useAddresses";
import { type Quote, seenQuote } from "@/lib/checkout/seenQuote";
import { usePlaceOrder, useQuote } from "@/lib/checkout/useCheckout";
import { useBagClosed } from "@/lib/shop/bagClosed";
import { useBag } from "@/lib/shop/ShopProvider";
import { countEvent } from "@/lib/visits";
import { CartSkeleton } from "../cart/CartSkeleton";
import { CouponField } from "../coupon/CouponField";
import { isAboutCoupon, useCouponText } from "../coupon/useCouponText";
import { EmptyState } from "../EmptyState";
import { isRefusal, useRefusalText } from "../login/useRefusalText";
import { type AddressInput, AddressStep, type Chosen } from "./AddressStep";
import { CheckoutLines } from "./CheckoutLines";
import { CheckoutSection } from "./CheckoutSection";
import { CheckoutTotals } from "./CheckoutTotals";
import { PlaceOrder } from "./PlaceOrder";
import { type OrderDetails, RecipientFields } from "./RecipientFields";

/** The server allows as many. */
const NOTE_LENGTH = 300;

/** What takes the focus after a press: the message, or what stands in place of the form. */
const EXPLANATION = "[data-checkout-message], [data-instead-of-form] a";

/** Everything on the checkout page (011, US1): where to, what, how to pay, and one press that orders it. */
export function CheckoutView({ locale, whatsApp }: { locale: Locale; whatsApp?: string | null }) {
  const t = useTranslations("storefront.checkout");
  const cart = useTranslations("storefront.cart");
  const refusalText = useRefusalText(locale);
  const couponText = useCouponText(locale);

  const list = useAddresses(locale);
  const governorates = useGovernorates(locale);
  const keepAddresses = useKeepAddresses(locale);
  const isKnown = list.data !== undefined && governorates.data !== undefined;

  /** What she chose. Until then it is her default address. */
  const [choice, setChoice] = useState<Chosen>();
  /** Typed for this order only. */
  const [draft, setDraft] = useState<AddressInput>();
  const [isEditing, setEditing] = useState(false);
  /** Governorates that the server refused, whatever the lists said a moment ago. */
  const [refused, setRefused] = useState<readonly number[]>([]);

  const addresses = list.data ?? [];
  const served = (governorates.data ?? []).filter(({ id }) => !refused.includes(id));
  const isServed = (id: number) => served.some((governorate) => governorate.id === id);
  const usable = addresses.filter((one) => one.deliverable && isServed(one.governorateId));
  const chosen =
    isKnown && addresses.length === 0
      ? "other"
      : (choice ?? usable.find((address) => address.isDefault)?.id);
  const address = usable.find(({ id }) => id === chosen);
  const typed = chosen === "other" && !isEditing && draft && isServed(draft.governorateId);
  const isFormOpen = chosen === "other" && !typed;
  const governorateId = address?.governorateId ?? (typed ? draft.governorateId : undefined);

  const quote = useQuote(locale, governorateId, isKnown);
  if (
    governorateId !== undefined &&
    !refused.includes(governorateId) &&
    isRefusal(quote.error, "GOVERNORATE_NOT_SERVED")
  )
    setRefused([...refused, governorateId]);

  /** There is something she can order, so the form is what she sees. */
  const hasBegun =
    isKnown && !!quote.data?.lines.length && quote.data.blockedBy !== "TOO_MANY_OPEN_ORDERS";
  useEffect(() => {
    if (hasBegun) countEvent("begin_checkout");
  }, [hasBegun]);

  const bag = useBag();
  /** Her code is being put in the bag or taken out, and then the quote is read again. */
  const [isCouponChanging, setCouponChanging] = useState(false);

  const order = usePlaceOrder();
  /** One for the whole visit: however often it is sent, there is one order. */
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const isSending = useRef(false);
  const details = useForm<OrderDetails>({
    defaultValues: { isForOther: false, recipientName: "", recipientPhone: "", note: "" },
  });
  const { errors } = details.formState;

  /** The one message above the button. A new object each time, so the focus goes there again. */
  const [notice, setNotice] = useState<{ text?: string }>({});
  /** The quote she had agreed to when a refusal showed that it had changed. */
  const [before, setBefore] = useState<Quote>();

  const root = useRef<HTMLDivElement>(null);
  const addressForm = useRef<HTMLFormElement>(null);
  /** She pressed "Place order" with the address form still open, so she waits for an answer down there. */
  const isFormSentByOrder = useRef(false);
  /** What takes the focus once the page shows it, because what she pressed is gone or explained elsewhere. */
  const focusNext = useRef<string>(undefined);

  useEffect(() => {
    const target = focusNext.current && root.current?.querySelector<HTMLElement>(focusNext.current);
    if (!target) return;
    focusNext.current = undefined;
    target.focus();
  });

  /** Says it above the button. Without a text the page itself shows what is wrong. */
  function tell(text?: string) {
    focusNext.current = EXPLANATION;
    setNotice({ text });
  }

  /** Something else is ordered now, so what was said about the last try is over. */
  function startOver() {
    setNotice({});
    setBefore(undefined);
  }

  function choose(next: Chosen) {
    setChoice(next);
    startOver();
  }

  /** The address form is done: the address is chosen, and the delivery to it is worked out. */
  function use(next: Chosen) {
    choose(next);
    setEditing(false);
    if (isFormSentByOrder.current) tell(t("notice.shippingAdded"));
    else focusNext.current = `input[name="address"][value="${next}"]`;
  }

  function confirm() {
    if (isFormOpen && served.length > 0) {
      isFormSentByOrder.current = true;
      addressForm.current?.requestSubmit();
    } else if (governorateId === undefined) tell(t("notice.chooseAddress"));
    else void details.handleSubmit(place)();
  }

  async function place({ isForOther, recipientName, recipientPhone, note }: OrderDetails) {
    const seen = quote.data && seenQuote(quote.data);
    if (!seen || isSending.current) return;
    isSending.current = true;
    setNotice({});
    try {
      const { orderNumber } = await order.mutateAsync({
        params: inLanguage(locale),
        body: {
          seen,
          idempotencyKey,
          addressId: address?.id ?? null,
          address: address ? null : (draft ?? null),
          recipient: isForOther ? { name: recipientName, phone: recipientPhone } : null,
          note: note.trim() || null,
        },
      });
      countEvent("order_placed");
      // Loaded afresh, so the header counts the bag again, and "back" does not lead to this form.
      window.location.replace(`/${locale}/checkout/success/${orderNumber}`);
    } catch (refusal) {
      await explain(refusal);
      isSending.current = false;
    }
  }

  /** After a change of the bag that she made herself, so there is nothing to explain. */
  async function readNewBag() {
    startOver();
    const { isError } = await quote.refetch();
    if (isError) tell(t("failed"));
  }
  useBagClosed(() => {
    // While an order is on its way, its answer decides what the page shows.
    if (isKnown && !isSending.current) void readNewBag();
  });

  /** Undefined once the code is in the bag, otherwise why it is not. */
  async function applyCoupon(code: string) {
    setCouponChanging(true);
    const change = await bag.applyCoupon(code, locale);
    // Another tab emptied the bag, or she ordered it.
    if ("cart" in change || change.problem === "CART_EMPTY") await readNewBag();
    setCouponChanging(false);
    return "cart" in change ? undefined : change;
  }

  /** True once the code is gone. */
  async function removeCoupon() {
    if (isSending.current) return false;
    setCouponChanging(true);
    const { problem } = await bag.removeCoupon(locale);
    if (problem) tell(cart("changeFailed"));
    else await readNewBag();
    setCouponChanging(false);
    return !problem;
  }

  /** Reads again what she would order now. The text is left out when the page then shows the reason itself. */
  async function readAgain(text: string) {
    const { data, isError } = await quote.refetch();
    if (isError) tell(t("failed"));
    else tell(data?.blockedBy || data?.lines.length === 0 ? undefined : text);
  }

  async function explain(refusal: unknown) {
    const { code, status, errors: fields, remaining } = refusal instanceof ApiError ? refusal : {};
    // She is already on her way to the sign-in.
    if (status === 401) return;
    if (isAboutCoupon(code)) {
      setBefore(quote.data);
      return readAgain(
        t("notice.couponGone", { reason: couponText({ problem: code, remaining }) }),
      );
    }

    switch (code) {
      case "PRICE_CHANGED":
      case "BAG_CHANGED":
      case "OUT_OF_STOCK":
      case "COUPON_CHANGED":
        setBefore(quote.data);
        return readAgain(t(changes[code]));
      case "CART_EMPTY":
        return readAgain(t("notice.bagChanged"));
      case "TOO_MANY_OPEN_ORDERS":
      case "COD_LIMIT_EXCEEDED":
        return readAgain(t("notice.busy"));
      case "GOVERNORATE_NOT_SERVED":
        if (chosen !== undefined) setChoice(chosen);
        if (governorateId !== undefined) setRefused([...refused, governorateId]);
        return tell(t("notice.notServed"));
      case "ADDRESS_NOT_FOUND":
        // Not the next default by itself: she chooses where it goes instead.
        if (chosen !== undefined) setChoice(chosen);
        await list.refetch();
        return tell(t("notice.addressGone"));
      case "VALIDATION_FAILED":
        return showAtField(fields ?? {});
      case "CUSTOMER_BLOCKED":
        return tell(t("notice.blocked"));
      case "RATE_LIMITED":
        return tell(refusalText(refusal));
      case "CONCURRENCY_CONFLICT":
        return tell(t("notice.busy"));
      default:
        // The order may have been made and only the answer was lost. The same key asks for it again.
        return tell(t("notice.failed"));
    }
  }

  function showAtField(refusedFields: object) {
    const messages = {
      recipientName: t("recipient.nameError"),
      recipientPhone: t("recipient.phoneError"),
      note: t("payment.noteError"),
    };
    const wrong = (Object.keys(messages) as (keyof typeof messages)[]).filter(
      (name) => name in refusedFields,
    );
    wrong.forEach((name, index) =>
      details.setError(name, { message: messages[name] }, { shouldFocus: index === 0 }),
    );
    if (wrong.length > 0) return;
    if (!draft || address) return tell(t("notice.busy"));
    setEditing(true);
    tell(t("notice.addressRefused"));
  }

  const failure = list.error ?? governorates.error ?? quote.error;
  if (!isKnown || !quote.data) {
    // After a 401 she is already on her way to the sign-in.
    if (!failure || (failure instanceof ApiError && failure.status === 401))
      return <Placeholder loading={t("loading")} />;
    return (
      <div className="grid justify-items-start gap-4">
        <Alert tone="danger" className="w-full">
          {t("failed")}
        </Alert>
        <Button
          variant="outline"
          onClick={() => {
            if (!list.data) void list.refetch();
            if (!governorates.data) void governorates.refetch();
            if (isKnown) void quote.refetch();
          }}
        >
          {t("retry")}
        </Button>
      </div>
    );
  }

  const { lines, leftOut, blockedBy, coupon } = quote.data;
  /** The amounts are of the bag before her last change. */
  const isCounting = quote.isFetching || isCouponChanging;
  // After a success until the confirmation is there: nothing must look ready again.
  const isOrdering = order.isPending || order.isSuccess;
  let content;
  if (lines.length === 0) {
    content = (
      <EmptyState
        data-instead-of-form
        icon="bag"
        title={leftOut.length > 0 ? t("nothingLeft") : cart("empty")}
        lead={leftOut.length > 0 ? t("nothingLeftLead") : cart("emptyLead")}
      >
        {leftOut.length > 0 ? (
          <Button href={`/${locale}/cart`}>{cart("view")}</Button>
        ) : (
          <Button href={`/${locale}/new`}>{cart("browse")}</Button>
        )}
      </EmptyState>
    );
  } else if (blockedBy === "TOO_MANY_OPEN_ORDERS") {
    content = (
      <EmptyState
        data-instead-of-form
        icon="truck"
        title={t("tooMany.title")}
        lead={t("tooMany.lead")}
      >
        <div className="flex flex-wrap justify-center gap-3">
          <Button href={`/${locale}/account/orders`}>{t("tooMany.orders")}</Button>
          {whatsApp && (
            <Button variant="outline" href={whatsAppLink(whatsApp)}>
              {t("whatsApp")}
            </Button>
          )}
        </div>
      </EmptyState>
    );
  } else {
    content = (
      <FormProvider {...details}>
        <CheckoutSection title={t("delivery.title")}>
          {/* Any press in here, also Enter in a field, sends the address form for its own sake. */}
          <div onClickCapture={() => (isFormSentByOrder.current = false)}>
            <AddressStep
              locale={locale}
              addresses={addresses}
              governorates={served}
              chosen={chosen}
              onChoose={choose}
              draft={draft}
              isFormOpen={isFormOpen}
              onEdit={() => {
                focusNext.current = 'select[name="governorateId"]';
                setEditing(true);
              }}
              onUse={(next) => {
                setDraft(next);
                use("other");
              }}
              onSaved={(answer) => {
                void keepAddresses(answer).then(() => use(addedTo(addresses, answer) ?? "other"));
              }}
              onOutdated={() => {
                void list.refetch();
                void governorates.refetch();
              }}
              form={addressForm}
              shipping={quote.isPlaceholderData ? undefined : quote.data.shipping}
            />
          </div>
          <RecipientFields />
        </CheckoutSection>
        <CheckoutSection
          title={t("pieces.title")}
          action={
            <Button variant="link" href={`/${locale}/cart`} prefetch={false}>
              {t("pieces.edit")}
            </Button>
          }
        >
          <CheckoutLines quote={quote.data} locale={locale} />
        </CheckoutSection>
        <CheckoutSection title={t("payment.title")}>
          <div className="flex gap-3">
            <Icon name="truck" className="mt-0.5 text-ink-muted" />
            <div className="grid gap-1">
              <p className="font-semibold text-ink">{t("payment.cash")}</p>
              <p className="text-ink-muted">{t("payment.cashLead")}</p>
            </div>
          </div>
          <TextArea
            {...details.register("note")}
            label={t("payment.note")}
            hint={t("payment.noteHint")}
            error={errors.note?.message}
            maxLength={NOTE_LENGTH}
          />
        </CheckoutSection>
        <CheckoutTotals
          quote={quote.data}
          before={before}
          promo={
            <CouponField
              coupon={coupon}
              busy={isCounting || isOrdering}
              onApply={applyCoupon}
              onRemove={removeCoupon}
              locale={locale}
            />
          }
          busy={isCounting}
          locale={locale}
        >
          <PlaceOrder
            quote={quote.data}
            notice={notice.text}
            busy={isCounting || isOrdering}
            onPlace={confirm}
            whatsApp={whatsApp}
            locale={locale}
          />
        </CheckoutTotals>
      </FormProvider>
    );
  }

  return (
    <div ref={root} className="grid grid-cols-1 gap-6">
      {content}
    </div>
  );
}

/** What was different when she pressed. */
const changes = {
  PRICE_CHANGED: "notice.priceChanged",
  BAG_CHANGED: "notice.bagChanged",
  OUT_OF_STOCK: "notice.outOfStock",
  COUPON_CHANGED: "notice.couponChanged",
} as const;

/** As tall as the page of a customer with one address and two pieces. */
function Placeholder({ loading }: { loading: string }) {
  const card = "grid gap-5 rounded-lg bg-surface-raised p-5 shadow-sm md:p-8";
  return (
    <div className="grid grid-cols-1 gap-6">
      <p role="status" className="sr-only">
        {loading}
      </p>
      <div aria-hidden className={card}>
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-36" />
        <Skeleton className="h-16" />
      </div>
      <div aria-hidden className={card}>
        <Skeleton className="h-8 w-1/3" />
        <CartSkeleton lines={2} />
      </div>
      <div aria-hidden className={card}>
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-36" />
      </div>
    </div>
  );
}
