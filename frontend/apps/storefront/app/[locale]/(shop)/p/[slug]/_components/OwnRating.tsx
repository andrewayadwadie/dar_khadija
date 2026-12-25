import type { components } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { Alert, AlertPanel, Badge, Button, Modal, Rating } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useInTurn } from "@/lib/shop/ShopProvider";

/** From this many ratings on the shop shows a product's stars. */
const MIN_RATINGS = 3;

/** docs/design/013: to her a declined comment is "not published", which is no fault of hers. */
const tones = { PENDING: "warning", PUBLISHED: "success", NOT_PUBLISHED: "neutral" } as const;

/** Her stars and her comment as she sent them, what became of them, and the way to change or delete them. */
export function OwnRating({
  locale,
  productId,
  review: { rating, comment, status },
  thanksFor,
  onEdit,
  onDeleted,
}: {
  locale: Locale;
  productId: number;
  review: components["schemas"]["MyReviewView"];
  /** Right after she sent it: how many ratings the product has now. */
  thanksFor?: number;
  onEdit: () => void;
  onDeleted: () => void;
}) {
  const t = useTranslations("storefront.rate");
  const inTurn = useInTurn();
  const [isAsking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState<"no" | "now" | "failed">("no");

  async function remove() {
    setDeleting("now");
    try {
      await inTurn((api) =>
        api.DELETE("/api/v1/products/{productId}/my-review", { params: { path: { productId } } }),
      );
      onDeleted();
    } catch {
      setDeleting("failed");
    }
  }

  return (
    // It takes the focus, so a screen reader reads the thanks without a live region.
    <div data-own-rating tabIndex={-1} className="grid grid-cols-1 gap-4 rounded-sm">
      {thanksFor !== undefined && (
        <AlertPanel tone="success" title={t("thanks")}>
          {/* The stars of a declined review stay out of the figures when only they change. */}
          {status !== "NOT_PUBLISHED" && (
            <>
              {t(status === "PENDING" ? "countedWithComment" : "counted")}
              {thanksFor < MIN_RATINGS && ` ${t("untilThree")}`}
            </>
          )}
        </AlertPanel>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Rating value={rating} size={24} locale={locale} />
        {status !== "COUNTED" && <Badge tone={tones[status]}>{t(`status.${status}`)}</Badge>}
      </div>
      {comment && (
        <p dir="auto" className="text-body wrap-anywhere whitespace-pre-line text-ink">
          {comment}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button variant="outline" aria-label={t("editLabel")} onClick={onEdit}>
          {t("edit")}
        </Button>
        <Button
          variant="ghost"
          aria-label={t("deletion.title")}
          aria-haspopup="dialog"
          onClick={() => {
            setDeleting("no");
            setAsking(true);
          }}
        >
          {t("delete")}
        </Button>
      </div>
      <Modal
        open={isAsking}
        onClose={() => setAsking(false)}
        title={t("deletion.title")}
        footer={
          <>
            <Button variant="secondary" loading={deleting === "now"} onClick={() => void remove()}>
              {t("deletion.confirm")}
            </Button>
            <Button variant="ghost" onClick={() => setAsking(false)}>
              {t("cancel")}
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          {deleting === "failed" && <Alert tone="danger">{t("deletion.failed")}</Alert>}
          <p className="text-body text-ink">{t("deletion.question")}</p>
        </div>
      </Modal>
    </div>
  );
}
