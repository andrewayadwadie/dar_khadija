"use client";

import { useApi } from "@dar-khadija/api-client";
import { formatDate } from "@dar-khadija/i18n";
import {
  Alert,
  Button,
  Drawer,
  IconButton,
  Rating,
  Switch,
  TextArea,
  useLocale,
} from "@dar-khadija/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { type ReactNode, useRef, useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { errorCode, useCodeText } from "@/lib/use-error-text";
import { decisions } from "./BulkBar";
import { ReviewBadges, ReviewedProduct, Reviewer } from "./columns";
import type { ReviewStatus } from "./filters";
import { isErased, MAX_NOTE, type Review, REVIEW, useReviewNames } from "./reviews";

/** It is not what she read any more: she reads it again before she decides. */
const STALE = "CONCURRENCY_CONFLICT";
const isStale = (code: string | undefined) => code === STALE || code === "REVIEW_CHANGED";
const GONE = "REVIEW_NOT_FOUND";

/** One whole review: the decision, a place on the home page, and a note for the other admins. */
export function ReviewDrawer({
  first,
  canWrite,
  open,
  onClose,
  onChange,
}: {
  /** As it was in the list; every change here brings a newer one. */
  first: Review;
  canWrite: boolean;
  open: boolean;
  onClose: () => void;
  /** With the review as it is now, or with nothing when it is not what the list shows. */
  onChange: (review?: Review) => void;
}) {
  const t = useTranslations("dashboard.reviews");
  const { t: ui, lang } = useLocale();
  const { name } = useReviewNames();
  const codeText = useCodeText();
  const [review, setReview] = useState(first);
  const { problem, busy, decide, feature, saveNote, reload } = useChanges(review, (fresh) => {
    if (fresh) setReview(fresh);
    onChange(fresh);
  });
  const decision = useRef<HTMLDivElement>(null);

  const title = t("drawer.title", { name: name(review) });
  const isGone = problem === GONE;
  const isLocked = isGone || isStale(problem);
  const hasComment = review.comment !== null;
  // Without a comment there is nothing that could wait for a decision.
  const offered = decisions.filter(
    (status) => status !== review.status && (hasComment || status !== "Pending"),
  );

  /** The button she pressed is gone then, so the focus goes to what it did. */
  async function thenRead(change: Promise<boolean>) {
    if (await change) setTimeout(() => decision.current?.focus());
  }

  return (
    <Drawer open={open} onClose={onClose} label={title} className="sm:max-w-130!">
      <div className="flex flex-none items-center justify-between gap-4 border-b border-line px-6 py-4.5">
        <h2 className="min-w-0 font-display text-heading-3 wrap-anywhere text-ink-heading">
          {title}
        </h2>
        <IconButton icon="close" variant="quiet" label={ui("close")} onClick={onClose} />
      </div>

      <div className="grid flex-1 content-start gap-6 p-6">
        <ReviewedProduct product={review.product} />

        <div className="grid justify-items-start gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <Rating value={review.rating} size={20} />
            <span className="text-body-sm text-ink-muted">{formatDate(review.sentAt, lang)}</span>
          </div>
          {hasComment ? (
            <p
              dir="auto"
              className="w-full text-body-lg whitespace-pre-line wrap-anywhere text-ink"
            >
              {review.comment}
            </p>
          ) : (
            <p className="text-body text-ink-muted">{t("noComment")}</p>
          )}
          <Reviewer review={review} />
        </div>

        <div
          ref={decision}
          tabIndex={-1}
          className="grid justify-items-start gap-2 rounded-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus"
        >
          <ReviewBadges review={review} />
          {review.moderatedBy && review.moderatedAt && (
            <p className="text-body-sm text-ink-muted">
              {t.rich("drawer.decision", {
                status: t(`statuses.${review.status}`),
                admin: () => <bdi>{review.moderatedBy}</bdi>,
                date: formatDate(review.moderatedAt, lang),
              })}
            </p>
          )}
        </div>

        {problem && (
          <Alert
            tone="danger"
            action={
              isStale(problem) && (
                <Button variant="outline" size="sm" onClick={() => void thenRead(reload())}>
                  {t("drawer.reload")}
                </Button>
              )
            }
          >
            {isStale(problem) ? t("drawer.stale") : codeText(problem)}
          </Alert>
        )}

        {canWrite && hasComment && (
          <Switch
            label={t("drawer.feature")}
            description={t(
              review.status === "Approved" ? "drawer.featureHint" : "drawer.approveFirst",
            )}
            checked={review.isFeatured}
            disabled={review.status !== "Approved" || isLocked}
            onChange={({ currentTarget: { checked } }) => void feature(checked)}
          />
        )}

        {!isErased(review) && (
          <Note
            review={review}
            canWrite={canWrite}
            disabled={isLocked}
            saving={busy === "note"}
            onSave={saveNote}
          />
        )}
      </div>

      {canWrite && !isGone && (
        <Footer>
          {offered.map((status) => (
            <Button
              key={status}
              variant={status === "Approved" ? "primary" : "outline"}
              disabled={isLocked}
              loading={busy === status}
              onClick={() => void thenRead(decide(status))}
            >
              {t(`actions.${status}`)}
            </Button>
          ))}
        </Footer>
      )}
    </Drawer>
  );
}

function Footer({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 flex flex-none flex-wrap gap-3 border-t border-line bg-surface-raised px-6 py-4">
      {children}
    </div>
  );
}

function Note({
  review: { internalNote },
  canWrite,
  disabled,
  saving,
  onSave,
}: {
  review: Review;
  canWrite: boolean;
  disabled: boolean;
  saving: boolean;
  onSave: (note: string | null) => Promise<boolean>;
}) {
  const t = useTranslations("dashboard.reviews.drawer");
  const toast = useToast();
  /** Kept when the review is loaded again: she wrote it. */
  const [typed, setTyped] = useState<string>();
  const note = typed ?? internalNote ?? "";
  const isSaved = note.trim() === (internalNote ?? "");

  if (!canWrite) {
    return (
      internalNote && (
        <div className="grid gap-1">
          <h3 className="text-title text-ink">{t("note")}</h3>
          <p dir="auto" className="text-body whitespace-pre-line wrap-anywhere">
            {internalNote}
          </p>
        </div>
      )
    );
  }

  return (
    <form
      className="grid gap-3"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!isSaved && !(await onSave(note.trim() || null))) return;
        setTyped(undefined);
        toast("success", t("noteSaved"));
      }}
    >
      <TextArea
        label={t("note")}
        hint={t("notePrivate")}
        value={note}
        maxLength={MAX_NOTE}
        rows={3}
        onChange={({ currentTarget: { value } }) => setTyped(value)}
      />
      <Button
        type="submit"
        variant="outline"
        size="sm"
        className="justify-self-start"
        loading={saving}
        disabled={disabled}
      >
        {t("saveNote")}
      </Button>
    </form>
  );
}

/** The call went well, but this review was not changed. */
class Refused extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

type Task = ReviewStatus | "feature" | "note";

/**
 * The changes to one review, one at a time. Each sends the version she has read, and each says
 * whether it was made.
 */
function useChanges(review: Review, onChange: (review?: Review) => void) {
  const api = useApi();
  const queryClient = useQueryClient();
  const status = api.useMutation("post", "/api/v1/admin/reviews/status");
  const featured = api.useMutation("put", "/api/v1/admin/reviews/{id}/featured");
  const note = api.useMutation("put", "/api/v1/admin/reviews/{id}/note");
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState<Task | "reload">();
  const { id, version } = review;
  const path = { params: { path: { id } } };

  const read = () =>
    queryClient.fetchQuery({ ...api.queryOptions("get", REVIEW, path), staleTime: 0 });

  async function run(task: Task | "reload", change: () => Promise<Review>) {
    if (busy) return false;
    setBusy(task);
    setProblem(undefined);
    try {
      onChange(await change());
      return true;
    } catch (error) {
      const code = error instanceof Refused ? error.code : errorCode(error);
      setProblem(code);
      if (code === GONE || isStale(code)) onChange();
      return false;
    } finally {
      setBusy(undefined);
    }
  }

  return {
    problem,
    busy,
    reload: () => run("reload", read),
    decide: (to: ReviewStatus) =>
      run(to, async () => {
        const { skipped } = await status.mutateAsync({
          body: { status: to, reviews: [{ id, version }] },
        });
        if (skipped[0]) throw new Refused(skipped[0].code);
        try {
          return await read();
        } catch (error) {
          // It was decided, so what she sees is out of date.
          throw new Refused(errorCode(error) === GONE ? GONE : STALE);
        }
      }),
    feature: (isFeatured: boolean) =>
      run("feature", () => featured.mutateAsync({ ...path, body: { isFeatured, version } })),
    saveNote: (text: string | null) =>
      run("note", () => note.mutateAsync({ ...path, body: { note: text, version } })),
  };
}
