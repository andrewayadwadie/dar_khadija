"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import type { Messages } from "@dar-khadija/i18n";
import { Alert, useLocale } from "@dar-khadija/ui";
import { Check, Undo2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { BarButton, SelectionBar } from "@/components/SelectionBar";
import { useToast } from "@/components/ToastProvider";
import { useCodeText, useErrorText } from "@/lib/use-error-text";
import type { ReviewStatus, Tab } from "./filters";
import { type Review, useRefreshReviews, useReviewNames } from "./reviews";

type Result = components["schemas"]["ReviewStatusResult"];
type Reason = keyof Messages["dashboard"]["reviews"]["reasons"];

/** In the order she needs them. */
export const decisions = ["Approved", "Declined", "Pending"] as const satisfies ReviewStatus[];

const icons = { Approved: Check, Declined: X, Pending: Undo2 };

/** What one bulk decision did, with the names the reviews had when she ticked them. */
export interface Outcome extends Result {
  status: ReviewStatus;
  names: ReadonlyMap<number, string>;
}

/** Decides on the reviews as she read them, then brings the lists and the counts up to date. */
export function useDecide(onDone: (outcome: Outcome) => void) {
  const toast = useToast();
  const errorText = useErrorText();
  const refresh = useRefreshReviews();
  const { rowName } = useReviewNames();
  const decide = useApi().useMutation("post", "/api/v1/admin/reviews/status");

  return {
    pending: decide.isPending,
    async send(reviews: Review[], status: ReviewStatus) {
      try {
        const result = await decide.mutateAsync({
          body: { status, reviews: reviews.map(({ id, version }) => ({ id, version })) },
        });
        onDone({
          ...result,
          status,
          names: new Map(reviews.map((review) => [review.id, rowName(review)])),
        });
      } catch (error) {
        toast("danger", errorText(error));
      }
      await refresh();
    },
  };
}

export function BulkBar({
  tab,
  count,
  onDecide,
  onClear,
  pending,
}: {
  /** Its own status is not offered: these reviews have it already. */
  tab: Tab;
  count: number;
  onDecide: (status: ReviewStatus) => void;
  onClear: () => void;
  pending: boolean;
}) {
  const t = useTranslations("dashboard.reviews");
  const { num } = useLocale();

  return (
    <SelectionBar
      label={t("bulk")}
      count={t("selected", { count, shown: num(count) })}
      clearLabel={t("clear")}
      onClear={onClear}
    >
      {decisions
        .filter((status) => status !== tab)
        .map((status) => {
          const Icon = icons[status];
          return (
            <BarButton
              key={status}
              icon={<Icon size={16} />}
              disabled={pending}
              onClick={() => onDecide(status)}
            >
              {t(`actions.${status}`)}
            </BarButton>
          );
        })}
    </SelectionBar>
  );
}

/** What happened, and for each skipped review why, until she closes it. */
export function BulkResult({ outcome, onClose }: { outcome: Outcome; onClose: () => void }) {
  const t = useTranslations("dashboard.reviews");
  const { num } = useLocale();
  const codeText = useCodeText();
  const { status, updated, skipped, names } = outcome;
  const reasonOf = (code: string) =>
    t.has(`reasons.${code as Reason}`) ? t(`reasons.${code as Reason}`) : codeText(code);

  return (
    <Alert
      tone={skipped.length > 0 ? "warning" : "success"}
      title={t(`result.${status}`, { count: updated.length, shown: num(updated.length) })}
      onClose={onClose}
    >
      {skipped.length > 0 && (
        <div className="grid gap-1">
          <p>{t("result.skipped", { count: skipped.length, shown: num(skipped.length) })}</p>
          <ul className="grid list-disc gap-1 ps-5">
            {skipped.map(({ id, code }) => (
              <li key={id}>
                <bdi className="font-semibold">{names.get(id) ?? `#${num(id)}`}</bdi>
                {": "}
                {reasonOf(code)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Alert>
  );
}
