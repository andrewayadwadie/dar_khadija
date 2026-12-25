"use client";

import type { components } from "@dar-khadija/api-client";
import { formatNumber, type Locale } from "@dar-khadija/i18n";
import { Alert, Button, StarInput, TextArea } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { type SubmitEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { type ReviewRefusal, useReviewErrorText } from "@/components/reviews/useReviewErrorText";
import { useInTurn } from "@/lib/shop/ShopProvider";
import { OwnRating } from "./OwnRating";

export interface RatingFormProps {
  locale: Locale;
  productId: number;
  /** What she sent before and how she signs, as the server said when the block opened. */
  mine: components["schemas"]["MyReviewState"];
  onClose: (deleted?: boolean) => void;
}

/** ReviewComment.MaxLength in the Domain. */
const MAX_LENGTH = 1000;
/** From here on the counter is also read out. */
const NEAR_THE_END = 900;

const starValues = [1, 2, 3, 4, 5] as const;

/** Tabs and the like come with pasted text, and the server takes only plain text. */
const plain = (text: string) =>
  text.replace(/\p{Cc}/gu, (character) => (character === "\n" ? character : " ")).trim();

/** Her rating of this product: what she sent, or the form to send or change it (013 US1). */
export function RatingForm({ locale, productId, mine, onClose }: RatingFormProps) {
  const [review, setReview] = useState(mine.review);
  const [name, setName] = useState(mine.name);
  const [view, setView] = useState<"form" | "sent" | "thanks">(mine.review ? "sent" : "form");
  /** How many ratings the product has with hers. The figures of the page come from its cache. */
  const [count, setCount] = useState<number>();
  const root = useRef<HTMLDivElement>(null);

  /** What she pressed made way for this, so it takes the focus, unless she has moved on. */
  useLayoutEffect(() => {
    if (document.activeElement !== document.body) return;
    const find = (selector: string) => root.current?.querySelector<HTMLElement>(selector);
    (find("[data-own-rating]") ?? find("input:checked") ?? find("input"))?.focus();
  }, [view]);

  return (
    <div
      ref={root}
      key={view}
      className="grid grid-cols-1 content-start rounded-lg bg-surface-raised p-5 shadow-sm transition-opacity duration-base ease-out md:p-6 starting:opacity-0"
    >
      {review && view !== "form" ? (
        <OwnRating
          locale={locale}
          productId={productId}
          review={review}
          thanksFor={view === "thanks" ? count : undefined}
          onEdit={() => setView("form")}
          onDeleted={() => onClose(true)}
        />
      ) : (
        <Fields
          locale={locale}
          productId={productId}
          review={review}
          name={name}
          onSent={(answer) => {
            setReview(answer.review);
            setName(answer.review.name);
            setCount(answer.rating.count);
            setView("thanks");
          }}
          onCancel={() => (review ? setView("sent") : onClose())}
        />
      )}
    </div>
  );
}

function Fields({
  locale,
  productId,
  review,
  name,
  onSent,
  onCancel,
}: {
  locale: Locale;
  productId: number;
  review: RatingFormProps["mine"]["review"];
  name: string | null;
  onSent: (answer: components["schemas"]["SentReview"]) => void;
  onCancel: () => void;
}) {
  const t = useTranslations("storefront.rate");
  const explain = useReviewErrorText(locale);
  const inTurn = useInTurn();
  const [stars, setStars] = useState(review?.rating ?? 0);
  const [typed, setTyped] = useState(review?.comment ?? "");
  const [refusal, setRefusal] = useState<ReviewRefusal>();
  const [isSending, setSending] = useState(false);
  const firstStar = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const counterId = useId();

  const comment = plain(typed);
  const used = comment.length;

  function refuse(reason: ReviewRefusal) {
    setRefusal(reason);
    if (reason.field === "stars") firstStar.current?.focus();
    if (reason.field === "comment") area.current?.focus();
  }

  /** What she has just mended is not wrong any more. */
  const mended = (field: ReviewRefusal["field"]) =>
    setRefusal((last) => (last?.field === field ? undefined : last));

  async function send(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSending) return;
    if (!stars) return refuse({ field: "stars", text: t("errors.noStars") });
    if (used > MAX_LENGTH) return refuse({ field: "comment", text: t("errors.tooLong") });
    if (!navigator.cookieEnabled) return refuse({ text: t("errors.noCookies") });

    setSending(true);
    setRefusal(undefined);
    try {
      const { data } = await inTurn((api) =>
        api.PUT("/api/v1/products/{productId}/my-review", {
          params: { path: { productId }, query: { lang: locale } },
          body: { rating: stars, comment: comment || null },
        }),
      );
      if (data) return onSent(data);
      refuse(explain(undefined));
    } catch (error) {
      refuse(explain(error));
    }
    setSending(false);
  }

  const errorOf = (field: ReviewRefusal["field"]) =>
    refusal?.field === field ? refusal?.text : undefined;

  return (
    <form noValidate onSubmit={(event) => void send(event)} className="grid grid-cols-1 gap-4">
      <StarInput
        ref={firstStar}
        label={t("yourStars")}
        names={starValues.map((value) => t(`stars.${value}`))}
        value={stars}
        onChange={(value) => {
          setStars(value);
          mended("stars");
        }}
        error={errorOf("stars")}
      />
      <div className="grid grid-cols-1 gap-1.5">
        <TextArea
          ref={area}
          name="comment"
          label={t("comment")}
          rows={4}
          // An empty field with "auto" would start at the left.
          dir={typed ? "auto" : undefined}
          value={typed}
          onChange={(event) => {
            setTyped(event.target.value);
            mended("comment");
          }}
          error={errorOf("comment")}
          aria-describedby={counterId}
        />
        <p
          id={counterId}
          aria-live={used >= NEAR_THE_END ? "polite" : "off"}
          className={`text-body-sm ${used > MAX_LENGTH ? "text-danger" : "text-ink-muted"}`}
        >
          {t("counter", { used: formatNumber(used, locale) })}
        </p>
      </div>
      <p className="text-body-sm wrap-anywhere text-ink-muted">
        {name ? t.rich("signed", { name: () => <bdi>{name}</bdi> }) : t("signedLike")}
      </p>
      {refusal && !refusal.field && <Alert tone="danger">{refusal.text}</Alert>}
      <div className="flex flex-wrap gap-3">
        {/* Add to bag keeps the one primary button of the page. */}
        <Button type="submit" variant="secondary" loading={isSending}>
          {t(review ? "save" : "send")}
        </Button>
        <Button variant="ghost" disabled={isSending} onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}
