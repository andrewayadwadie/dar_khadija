import type { Locale } from "@dar-khadija/i18n";
import { AlertPanel, Button, useLocale, whatsAppLink } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { Quote } from "@/lib/checkout/seenQuote";

/** The page's one primary button, below the one message about it. */
export function PlaceOrder({
  quote: { blockedBy, maxTotal },
  notice,
  busy,
  onPlace,
  whatsApp,
  locale,
}: {
  quote: Quote;
  /** Why nothing was ordered, or what to look at first. */
  notice?: string;
  busy: boolean;
  onPlace: () => void;
  whatsApp?: string | null;
  locale: Locale;
}) {
  const t = useTranslations("storefront.checkout");
  const { money } = useLocale(locale);
  const isOver = blockedBy === "COD_LIMIT_EXCEEDED" && maxTotal !== null;

  return (
    <>
      {(isOver || notice) && (
        // It takes the focus after a press, so it is read out without a live region of its own.
        <div
          data-checkout-message
          tabIndex={-1}
          className="rounded-sm outline-none"
          role={isOver ? "status" : undefined}
        >
          <AlertPanel tone="warning">
            {isOver ? t("overLimit", { max: money(maxTotal) }) : notice}
            {isOver && (
              <span className="mt-1 flex flex-wrap gap-x-5">
                <Button variant="link" href={`/${locale}/cart`} prefetch={false}>
                  {t("pieces.edit")}
                </Button>
                {whatsApp && (
                  <Button variant="link" href={whatsAppLink(whatsApp)}>
                    {t("whatsApp")}
                  </Button>
                )}
              </span>
            )}
          </AlertPanel>
        </div>
      )}
      <Button size="lg" block disabled={isOver} loading={busy} onClick={onPlace}>
        {t("place")}
      </Button>
    </>
  );
}
