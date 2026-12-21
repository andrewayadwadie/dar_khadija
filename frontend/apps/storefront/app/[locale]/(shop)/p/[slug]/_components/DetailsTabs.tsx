import { formatNumber, type Locale } from "@dar-khadija/i18n";
import { Accordion, type AccordionItem, Tabs } from "@dar-khadija/ui";
import type { getTranslations } from "next-intl/server";
import Link from "next/link";
import { RichContent } from "@/components/RichContent";
import type { ProductDetailView } from "@/lib/api";
import { readSections } from "@/lib/rich-content";
import { SizeGuideContent } from "./SizeGuideContent";

export type ProductDetails = Pick<
  ProductDetailView,
  | "descriptionHtml"
  | "material"
  | "care"
  | "fit"
  | "modelInfo"
  | "occasions"
  | "season"
  | "sizeGuide"
  | "delivery"
  | "returnSummary"
  | "returnPolicyUrl"
>;

export function DetailsTabs({
  product,
  locale,
  t,
}: {
  product: ProductDetails;
  locale: Locale;
  t: Awaited<ReturnType<typeof getTranslations<"storefront.product.details">>>;
}) {
  const description = product.descriptionHtml ? readSections(product.descriptionHtml) : [];
  const attributes = [
    { label: t("material"), value: product.material },
    { label: t("care"), value: product.care },
    { label: t("fit"), value: product.fit },
    { label: t("model"), value: product.modelInfo },
    { label: t("occasion"), value: product.occasions?.join(locale === "ar" ? "، " : ", ") },
    { label: t("season"), value: product.season },
  ].filter(({ value }) => value);
  const { sizeGuide, delivery, returnSummary, returnPolicyUrl } = product;
  const sections: AccordionItem[] = [];

  if (description.length || attributes.length) {
    sections.push({
      id: "details",
      label: t("details"),
      content: (
        <div className="grid min-w-0 gap-4">
          {description.length > 0 && <RichContent sections={description} look="text" />}
          {attributes.length > 0 && (
            <dl className="grid gap-3 text-body-sm">
              {attributes.map(({ label, value }) => (
                <div key={label} className="grid gap-1">
                  <dt className="font-semibold text-ink-heading">{label}</dt>
                  <dd className="wrap-anywhere whitespace-pre-line">{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      ),
    });
  }

  if (sizeGuide) {
    sections.push({
      id: "size-fit",
      label: t("sizeFit"),
      content: <SizeGuideContent guide={sizeGuide} />,
    });
  }

  if (delivery || returnSummary || returnPolicyUrl) {
    sections.push({
      id: "delivery-returns",
      label: t("deliveryReturns"),
      content: (
        <div className="grid justify-items-start gap-3">
          {delivery && (
            <p>
              {delivery.minDays === delivery.maxDays
                ? t("deliveryDays", {
                    count: delivery.minDays,
                    shown: formatNumber(delivery.minDays, locale),
                  })
                : t("deliveryRange", {
                    min: formatNumber(delivery.minDays, locale),
                    max: formatNumber(delivery.maxDays, locale),
                  })}
            </p>
          )}
          {returnSummary && <p className="wrap-anywhere whitespace-pre-line">{returnSummary}</p>}
          {returnPolicyUrl && (
            <Link href={returnPolicyUrl} className="text-accent-text underline underline-offset-4">
              {t("readPolicy")}
            </Link>
          )}
        </div>
      ),
    });
  }

  if (sections.length === 0) return null;

  return (
    <>
      <div className="hidden md:block">
        <Tabs tabs={sections} />
      </div>
      <div className="md:hidden">
        <Accordion items={sections} />
      </div>
    </>
  );
}
