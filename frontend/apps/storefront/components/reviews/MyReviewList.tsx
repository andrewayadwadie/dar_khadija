"use client";

import { ApiError, useApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { Stagger, StaggerItem } from "@dar-khadija/motion";
import { Alert, Button, Modal, Toast } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { type MyReview, useDropMyReview, useMyReviews } from "@/lib/useMyReviews";
import { EmptyState } from "../EmptyState";
import { MyReviewCard, MyReviewPlaceholder } from "./MyReviewCard";

const title = (productId: number) => `[data-my-review="${productId}"] h2`;
const AFTER_THE_LAST = "[data-my-reviews-empty] a, [data-my-reviews-more]";

/** Everything on the page of her reviews (013 US4). */
export function MyReviewList({ locale }: { locale: Locale }) {
  const t = useTranslations("storefront.account.reviews");
  const account = useTranslations("storefront.account");
  const rate = useTranslations("storefront.rate.deletion");
  const list = useMyReviews(locale);
  const drop = useDropMyReview(locale);
  const remove = useApi().useMutation("delete", "/api/v1/products/{productId}/my-review");
  const [deleting, setDeleting] = useState<MyReview>();
  const [isDeleted, setDeleted] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  /** What takes the focus once the page shows it, because what she pressed is gone. */
  const focusNext = useRef<string>(undefined);

  // Runs after the dialog's own effect: until that has closed it, nothing outside it can take the focus.
  useEffect(() => {
    const target = focusNext.current && root.current?.querySelector<HTMLElement>(focusNext.current);
    if (!target) return;
    focusNext.current = undefined;
    target.focus();
  });

  const reviews = list.data?.pages.flatMap((page) => page.items) ?? [];
  const last = list.data?.pages.at(-1);

  function erase({ product: { id } }: MyReview) {
    const at = reviews.findIndex(({ product }) => product.id === id);
    const neighbour = reviews[at + 1] ?? reviews[at - 1];
    remove.mutate(
      { params: { path: { productId: id } } },
      {
        onSuccess: async () => {
          await drop(id);
          focusNext.current = neighbour ? title(neighbour.product.id) : AFTER_THE_LAST;
          setDeleted(true);
          setDeleting(undefined);
        },
      },
    );
  }

  async function more() {
    if (list.isFetchingNextPage) return;
    const { data, isFetchNextPageError } = await list.fetchNextPage();
    const first = data?.pages.at(-1)?.items[0];
    if (!first || isFetchNextPageError) return;
    // It is where the button was. The list may be drawn already, and then nothing else would look for it.
    const target = root.current?.querySelector<HTMLElement>(title(first.product.id));
    if (target) target.focus({ preventScroll: true });
    else focusNext.current = title(first.product.id);
  }

  if (!list.data) {
    // After a 401 she is already on her way to the sign-in.
    if (!list.error || (list.error instanceof ApiError && list.error.status === 401))
      return (
        <div className="grid gap-4">
          <p role="status" className="sr-only">
            {t("loading")}
          </p>
          <Placeholders count={3} />
        </div>
      );
    return (
      <>
        <Alert tone="danger">{t("failed")}</Alert>
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => void list.refetch()}
        >
          {account("retry")}
        </Button>
      </>
    );
  }

  return (
    <div ref={root} className="grid grid-cols-1 gap-4">
      {reviews.length > 0 ? (
        <Stagger as="ul" className="grid grid-cols-1 gap-4" aria-label={t("title")}>
          {reviews.map((item) => (
            <StaggerItem as="li" key={item.product.id} className="min-w-0">
              <MyReviewCard
                item={item}
                locale={locale}
                onDelete={() => {
                  remove.reset();
                  setDeleted(false);
                  setDeleting(item);
                }}
              />
            </StaggerItem>
          ))}
        </Stagger>
      ) : (
        // She may have deleted all that were loaded, and the next ones are on their way.
        !list.hasNextPage && (
          <EmptyState data-my-reviews-empty icon="star" title={t("empty")} lead={t("emptyLead")}>
            <Button href={`/${locale}/new`} prefetch={false}>
              {t("browse")}
            </Button>
          </EmptyState>
        )
      )}
      {/* They hold the place of the next reviews from the press on. */}
      {list.isFetchingNextPage && last && (
        <Placeholders count={Math.min(last.pageSize, last.total - reviews.length)} />
      )}
      {list.isFetchNextPageError && <Alert tone="danger">{t("moreFailed")}</Alert>}
      {list.hasNextPage && (
        <Button
          data-my-reviews-more
          variant="outline"
          className="justify-self-center"
          loading={list.isFetchingNextPage}
          onClick={() => void more()}
        >
          {t("more")}
        </Button>
      )}
      <Modal
        open={deleting !== undefined}
        onClose={() => setDeleting(undefined)}
        title={rate("title")}
        footer={
          <>
            <Button
              variant="secondary"
              loading={remove.isPending}
              onClick={() => deleting && erase(deleting)}
            >
              {rate("confirm")}
            </Button>
            <Button variant="ghost" onClick={() => setDeleting(undefined)}>
              {account("cancel")}
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          {remove.error && <Alert tone="danger">{rate("failed")}</Alert>}
          <p className="text-body text-ink">{rate("question")}</p>
        </div>
      </Modal>
      <Toast tone="success" open={isDeleted} onClose={() => setDeleted(false)}>
        {isDeleted && rate("done")}
      </Toast>
    </div>
  );
}

const Placeholders = ({ count }: { count: number }) =>
  Array.from({ length: Math.max(count, 0) }, (_, index) => <MyReviewPlaceholder key={index} />);
