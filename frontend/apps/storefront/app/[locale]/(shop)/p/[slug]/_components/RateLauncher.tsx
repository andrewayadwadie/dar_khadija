"use client";

import type { components } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { Button, cx, Skeleton } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import {
  type ComponentType,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useInTurn } from "@/lib/shop/ShopProvider";
import type { RatingFormProps } from "./RatingForm";

interface Opened {
  Form: ComponentType<RatingFormProps>;
  mine: components["schemas"]["MyReviewState"];
}

const never = () => () => {};
const isAskedFor = () => window.location.hash === "#rate";
const unknown = () => false;

/**
 * Opens her rating (013 US1), on a press or for an address that ends in #rate. Only then the form's code and her
 * own review are loaded, so a normal visit asks nothing about her.
 */
export function RateLauncher({ locale, productId }: { locale: Locale; productId: number }) {
  const t = useTranslations("storefront.rate");
  const tryAgain = useTranslations("storefront.quickAdd")("retry");
  const inTurn = useInTurn();
  /** The address ends in #rate, as the link of a delivered order does. */
  const asked = useSyncExternalStore(never, isAskedFor, unknown);
  /** "new" until something happened. */
  const [state, setState] = useState<"new" | "loading" | "failed" | "closed" | "deleted" | Opened>(
    "new",
  );
  const root = useRef<HTMLDivElement>(null);

  async function load(): Promise<Opened | "failed"> {
    try {
      const [{ RatingForm }, { data }] = await Promise.all([
        import("./RatingForm"),
        inTurn((api) =>
          api.GET("/api/v1/products/{productId}/my-review", {
            params: { path: { productId }, query: { lang: locale } },
            cache: "no-store",
          }),
        ),
      ]);
      return data ? { Form: RatingForm, mine: data } : "failed";
    } catch {
      return "failed";
    }
  }

  const loadFromAddress = useEffectEvent(() => void load().then(setState));
  useEffect(() => {
    if (asked) loadFromAddress();
  }, [asked]);

  /** The form took the focus with it, unless she has moved on. */
  useEffect(() => {
    if (state !== "new" && document.activeElement === document.body)
      root.current?.querySelector("button")?.focus();
  }, [state]);

  const opened = typeof state === "object" && state;
  const loading = state === "loading" || (state === "new" && asked);
  const failed = state === "failed";

  return (
    <div
      ref={root}
      className={cx(
        "grid min-w-0 grid-cols-1 content-start gap-3",
        // The height of the form, kept from the first paint when the address asks for it.
        (loading || opened) && "min-h-112",
        state === "new" && "group-target/rate:min-h-112",
      )}
    >
      <p
        role="status"
        className={state === "deleted" ? "text-body-sm text-ink-muted" : "sr-only empty:hidden"}
      >
        {loading && t("loading")}
        {state === "deleted" && t("deletion.done")}
      </p>
      {opened ? (
        <opened.Form
          locale={locale}
          productId={productId}
          mine={opened.mine}
          onClose={(deleted) => setState(deleted ? "deleted" : "closed")}
        />
      ) : loading ? (
        <Skeleton className="h-112 rounded-lg" />
      ) : (
        <>
          {failed && (
            <p role="alert" className="text-body-sm text-danger">
              {t("loadFailed")}
            </p>
          )}
          <Button
            variant="secondary"
            className="justify-self-start"
            onClick={() => {
              setState("loading");
              void load().then(setState);
            }}
          >
            {failed ? tryAgain : t("open")}
          </Button>
        </>
      )}
    </div>
  );
}
