"use client";

import type { components } from "@dar-khadija/api-client";
import { formatDate, formatMoney, formatTime } from "@dar-khadija/i18n";
import { useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";

export type Entry = components["schemas"]["AuditEntry"];
type Admin = Pick<components["schemas"]["AdminDetails"], "id" | "fullName">;

/** Past this, a value is cut and ends with "…". The whole text is in the database. */
export const longValue = 280;

/** Page fields come as draftTitleAr or publishedTitleAr: the version, then the field. */
const pageVersion = /^(draft|published)([A-Z].*)$/;
const moneyFields = new Set([
  "shippingFee",
  "subtotal",
  "total",
  "amountToCollect",
  "freeShippingThreshold",
  "price",
  "compareAtPrice",
  "costPrice",
  "maxDiscount",
  "minSubtotal",
]);
const dateFields = new Set([
  "from",
  "to",
  "publishedAt",
  "announcementStartsAt",
  "announcementEndsAt",
  "newUntil",
  "startsAt",
  "endsAt",
  "archivedAt",
  "featuredAt",
  "readAt",
]);
const htmlFields = /([bB]odyHtml|descriptionHtml)(Ar|En)$/;
const isoDate = /^\d{4}-\d{2}-\d{2}(T|$)/;
/** Ids, codes and addresses read left to right in Arabic too. */
const latinFields = new Set([
  "slug",
  "sku",
  "hex",
  "code",
  "codePrefix",
  "storageKey",
  "url",
  "videoUrl",
  "widths",
]);
/** What a coupon is limited to: a JSON list of ids. */
const idLists = new Set(["categoryIds", "productIds", "excludedProductIds"]);
/** Entities whose isActive means "shown to shoppers". */
const shownEntities = new Set([
  "Category",
  "ProductType",
  "AgeGroup",
  "Color",
  "Size",
  "Tag",
  "Material",
  "Occasion",
  "Season",
  "Fit",
]);

/**
 * Words for the names in an entry. A name without a translation is shown as it is.
 * @param admins for an entry that names one by the id.
 */
export function useEntryTexts(admins?: Admin[]) {
  const t = useTranslations("dashboard");
  const { lang, num } = useLocale();

  function translated(key: string, name: string) {
    const path = `${key}.${name}` as Parameters<typeof t>[0];
    return t.has(path) ? t(path) : name;
  }

  function field(name: string, entity?: string): string {
    const own = `audit.entityFields.${entity}.${name}` as Parameters<typeof t>[0];
    if (entity && t.has(own)) return t(own);
    const version = pageVersion.exec(name);
    // publishedAt has a name of its own; publishedTitleAr is the title of the published version.
    if (
      entity === "ContentPage" &&
      version &&
      !t.has(`audit.fields.${name}` as Parameters<typeof t>[0])
    ) {
      const [, which, rest = ""] = version;
      const inner = rest.charAt(0).toLowerCase() + rest.slice(1);
      return t(which === "draft" ? "audit.inDraft" : "audit.inPublished", {
        field: translated("audit.fields", inner),
      });
    }
    return translated("audit.fields", name);
  }

  /** Home section settings are stored as JSON: show them as "name: value" pairs. */
  function config(text: string) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return text;
    }
    const pairs: string[] = [];
    (function flatten(object: unknown, prefix: string) {
      if (!object || typeof object !== "object") return;
      for (const [key, item] of Object.entries(object)) {
        // An empty setting is left out: "Button: —" says nothing a missing button does not.
        if (key.startsWith("$") || item === null || item === "") continue;
        const name = prefix ? prefix + key.charAt(0).toUpperCase() + key.slice(1) : key;
        if (item && typeof item === "object") flatten(item, name);
        else pairs.push(`${field(name)}: ${value(name, item)}`);
      }
    })(parsed, "");
    return pairs.length ? pairs.join(lang === "ar" ? "، " : ", ") : t("common.none");
  }

  function value(name: string, item: unknown, entity?: string): string {
    if (item === null || item === undefined || item === "") return t("common.none");
    if (name === "isActive") {
      if (entity === "Governorate") return t(`store.shipping.${item ? "available" : "stopped"}`);
      if (entity === "SocialLink" || (entity && shownEntities.has(entity)))
        return t(`store.contact.${item ? "visible" : "hidden"}`);
      if (entity === "Coupon")
        return t(item ? "coupons.form.isActive" : "coupons.statuses.Disabled");
      if (entity === "ProductVariant") return t(`audit.values.${item ? "on" : "off"}`);
      if (!entity || entity === "AdminUser") return t(item ? "admins.active" : "admins.suspended");
    }
    if (name === "isVisible") return t(`store.contact.${item ? "visible" : "hidden"}`);
    if (typeof item === "boolean") return t(item ? "common.yes" : "common.no");
    if (name === "handledByAdminId") {
      const admin = admins?.find(({ id }) => id === item);
      if (admin) return admin.fullName;
    }
    if (typeof item === "number") {
      return moneyFields.has(name) ? formatMoney(item, lang) : num(item);
    }
    const text = typeof item === "string" ? item : JSON.stringify(item);
    if (dateFields.has(name) && isoDate.test(text)) {
      // newUntil is a day, with no time.
      return text.length === 10
        ? formatDate(text, lang)
        : `${formatDate(text, lang)} ${formatTime(text, lang)}`;
    }
    if (entity === "Report" && name === "report") return translated("reports.tabs", text);
    if (entity === "Report" && name === "groupBy") return translated("reports.groups", text);
    if (name === "role") return translated("roles", text);
    if (name === "preferredTheme") return translated("profile", text);
    if (name === "preferredLocale") return { ar: "العربية", en: "English" }[text] ?? text;
    if (name === "type" && entity === "HomeSection")
      return translated("store.homeSections.types", text);
    if (name === "type" && entity === "Order")
      return text === "Placed" ? t("orders.events.Placed") : translated("orders.statuses", text);
    if (name === "type" && entity === "Coupon") return translated("coupons.types", text);
    if (name === "scope" && entity === "Coupon") return translated("coupons.scopes", text);
    if (idLists.has(name)) return ids(text);
    if (name === "key" && entity === "ContentPage") return translated("store.pages.names", text);
    if (name === "config") return shorten(config(text));
    if (name === "status" && entity === "Product")
      return translated("catalog.products.statuses", text);
    if (name === "status" && entity === "Order") return translated("orders.statuses", text);
    if (name === "status" && entity === "Review") return translated("reviews.statuses", text);
    if (name === "status" && entity === "ContactMessage")
      return translated("messages.statuses", text);
    if (name === "cancelReason" && entity === "Order") return translated("orders.reasons", text);
    if (name === "group" && entity === "Size") return translated("catalog.lookups.groups", text);
    if (name === "table" && entity === "SizeGuide") return table(text);
    if (htmlFields.test(name)) return shorten(plainText(text));
    return shorten(text);
  }

  function ids(text: string) {
    const list = /^\[([\d,\s]*)\]$/.exec(text)?.[1];
    if (list === undefined) return shorten(text);
    const numbers = list.split(",").filter((id) => id.trim() !== "");
    if (numbers.length === 0) return t("common.none");
    return shorten(numbers.map((id) => num(Number(id))).join(lang === "ar" ? "، " : ", "));
  }

  /** A size guide's table is JSON: the log says how big it is, not every cell. */
  function table(text: string) {
    try {
      const { columns, rows } = JSON.parse(text) as { columns?: unknown[]; rows?: unknown[] };
      const counts = { rows: rows?.length ?? 0, columns: columns?.length ?? 0 };
      return t("audit.values.table", {
        ...counts,
        rowsShown: num(counts.rows),
        columnsShown: num(counts.columns),
      });
    } catch {
      return shorten(text);
    }
  }

  return {
    action: (name: string) => translated("audit.actions", name),
    entity: (name: string) => translated("audit.entities", name),
    field,
    value,
    /** Shown left to right: slugs, SKUs, colour codes and addresses. */
    isLatin: (name: string) => latinFields.has(name),
  };
}

/** Page bodies are HTML: the log shows their words, not their tags. */
export function plainText(html: string) {
  return html
    .replace(/<(br|\/p|\/h[1-6]|\/li|\/blockquote)\b[^>]*>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function shorten(text: string) {
  return text.length > longValue ? `${text.slice(0, longValue).trimEnd()}…` : text;
}
