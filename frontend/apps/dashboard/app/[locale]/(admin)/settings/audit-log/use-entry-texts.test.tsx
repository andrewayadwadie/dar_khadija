import { render, renderHook, screen } from "@testing-library/react";
import { LocaleProvider } from "@dar-khadija/ui";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import ar from "../../../../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../../../../packages/i18n/src/messages/en.json";
import { AuditTable } from "./AuditTable";
import { entityTypes } from "./filters";
import { type Entry, longValue, plainText, useEntryTexts } from "./use-entry-texts";

function texts(locale: "ar" | "en" = "ar", admins?: Parameters<typeof useEntryTexts>[0]) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <NextIntlClientProvider locale={locale} messages={locale === "ar" ? ar : en}>
      <LocaleProvider locale={locale}>{children}</LocaleProvider>
    </NextIntlClientProvider>
  );
  return renderHook(() => useEntryTexts(admins), { wrapper }).result.current;
}

/** Every field the settings entities write to the log, from their audit entries. */
const settingsFields: [entity: string, field: string][] = [
  ["SiteSettings", "lowStockThreshold"],
  ["SiteSettings", "freeShippingThreshold"],
  ["SiteSettings", "maxOrderTotal"],
  ["SiteSettings", "maxOpenOrders"],
  ["SiteSettings", "announcementAr"],
  ["SiteSettings", "announcementEn"],
  ["SiteSettings", "announcementUrl"],
  ["SiteSettings", "announcementActive"],
  ["SiteSettings", "announcementStartsAt"],
  ["SiteSettings", "announcementEndsAt"],
  ["SiteSettings", "seoTitleAr"],
  ["SiteSettings", "seoDescriptionEn"],
  ["SiteSettings", "defaultOgImageUrl"],
  ["ContentPage", "key"],
  ["ContentPage", "draftTitleAr"],
  ["ContentPage", "draftBodyHtmlEn"],
  ["ContentPage", "draftHeroImageUrl"],
  ["ContentPage", "publishedSeoDescriptionAr"],
  ["ContentPage", "publishedAt"],
  ["Governorate", "nameAr"],
  ["Governorate", "shippingFee"],
  ["Governorate", "deliveryDaysMin"],
  ["Governorate", "deliveryDaysMax"],
  ["Governorate", "isActive"],
  ["HomeSection", "type"],
  ["HomeSection", "isVisible"],
  ["HomeSection", "titleEn"],
  ["HomeSection", "subtitleAr"],
  ["HomeSection", "config"],
  ["SocialLink", "isActive"],
];

describe.each(["ar", "en"] as const)("in %s", (locale) => {
  it.each(settingsFields)("names %s.%s", (entity, field) => {
    expect(texts(locale).field(field, entity)).not.toBe(field);
  });
});

it.each(["ContentPage", "Governorate", "HomeSection", "SiteSettings", "StorePhone"])(
  "names the entity %s",
  (entity) => expect(texts().entity(entity)).not.toBe(entity),
);

describe("values", () => {
  it("says which version of a page changed", () => {
    expect(texts().field("draftTitleAr", "ContentPage")).toBe("العنوان بالعربية (المسودة)");
    expect(texts().field("publishedAt", "ContentPage")).toBe("تاريخ النشر");
    expect(texts("en").field("publishedBodyHtmlEn", "ContentPage")).toBe(
      "Content in English (published)",
    );
  });

  it("uses the words of each entity for being on", () => {
    const { value, field } = texts();
    expect(value("isActive", false, "Governorate")).toBe("متوقفة");
    expect(value("isActive", true, "SocialLink")).toBe("ظاهر");
    expect(value("isActive", false, "AdminUser")).toBe("موقوف");
    expect(field("isActive", "AdminUser")).toBe("حالة الحساب");
    expect(field("isActive", "Governorate")).toBe("التوصيل");
  });

  it("shows money with its currency and dates in words", () => {
    const { value } = texts("en");
    expect(value("shippingFee", 45.5, "Governorate")).toBe("45.50 EGP");
    expect(value("announcementEndsAt", "2026-12-31T20:00:00Z", "SiteSettings")).toBe(
      "31 December 2026 10:00 pm",
    );
  });

  it("names the page and the section type", () => {
    expect(texts().value("key", "returns", "ContentPage")).toBe("الاستبدال والاسترجاع");
    expect(texts().value("type", "NewIn", "HomeSection")).toBe("وصل حديثاً");
  });

  it("reads home section settings", () => {
    const json = JSON.stringify({
      $type: "banner",
      imageUrl: null,
      button: { textAr: "تسوقي", textEn: "Shop", link: "/new" },
    });
    expect(texts("en").value("config", json, "HomeSection")).toBe(
      "Button text in Arabic: تسوقي, Button text in English: Shop, Button link: /new",
    );
    expect(texts("en").value("config", '{"itemCount":8}', "HomeSection")).toBe("Items shown: 8");
  });

  it("shows the words of a page body, cut when long", () => {
    expect(plainText("<p>أهلاً&nbsp;بكِ</p><p>في <strong>دار</strong> خديجة</p>")).toBe(
      "أهلاً بكِ في دار خديجة",
    );
    const body = `<p>${"كلمة ".repeat(200)}</p>`;
    const shown = texts().value("draftBodyHtmlAr", body, "ContentPage");
    expect(shown).not.toContain("<p>");
    expect(shown.length).toBeLessThanOrEqual(longValue + 1);
    expect(shown.endsWith("…")).toBe(true);
  });
});

it("names three changed fields and counts the rest", () => {
  const changes = Object.fromEntries(
    [
      "announcementAr",
      "announcementEn",
      "announcementUrl",
      "announcementActive",
      "lowStockThreshold",
    ].map((field) => [field, { old: null, new: "x" }]),
  );
  const entry = {
    id: 1,
    createdAt: "2026-12-18T10:00:00Z",
    category: "Change",
    action: "Updated",
    entityType: "SiteSettings",
    entityId: "1",
    adminName: "خديجة",
    ip: null,
    changes,
  } as unknown as Entry;
  render(
    <NextIntlClientProvider locale="ar" messages={ar}>
      <AuditTable entries={[entry]} admins={[]} />
    </NextIntlClientProvider>,
  );

  expect(
    screen.getByText("نص الإعلان بالعربية، نص الإعلان بالإنجليزية، رابط الإعلان، و٢ غيرها"),
  ).toBeVisible();
});

/** Every field the catalogue entities write to the log, read from real entries (004). */
const catalogFields: Record<string, string[]> = {
  Category:
    "bannerImageUrl descriptionAr descriptionEn displayOrder homeProductsCount imageUrl isActive isDeleted nameAr nameEn parentId seoDescriptionAr seoDescriptionEn seoTitleAr seoTitleEn showOnHome slug".split(
      " ",
    ),
  Product:
    "ageGroupId bestSellerOrder careAr careEn categoryId compareAtPrice costPrice descriptionHtmlAr descriptionHtmlEn displayOrder fitId isBestSeller isDeleted materialId modelInfoAr modelInfoEn nameAr nameEn newUntil price productTypeId publishedAt ratingAverage ratingCount searchKeywordsAr searchKeywordsEn seasonId seoDescriptionAr seoDescriptionEn seoTitleAr seoTitleEn shortDescriptionAr shortDescriptionEn slug soldCount status videoUrl weightGrams".split(
      " ",
    ),
  ProductVariant:
    "colorId hasStockHistory isActive isRetired productId sizeId sku stockQuantity".split(" "),
  ProductImage:
    "altAr altEn colorId displayOrder height productId storageKey url width widths".split(" "),
  Color: "displayOrder hex isActive nameAr nameEn slug".split(" "),
  AgeGroup: "minAge maxAge nameAr slug".split(" "),
  Size: "code displayOrder group isActive".split(" "),
  SizeGuide: "categoryId notesAr notesEn productTypeId table titleAr titleEn".split(" "),
};
const catalogEntities = [
  ...Object.keys(catalogFields),
  "ProductType",
  "Tag",
  "Material",
  "Occasion",
  "Season",
  "Fit",
];

describe.each(["ar", "en"] as const)("catalogue in %s", (locale) => {
  it.each(Object.entries(catalogFields).flatMap(([e, fields]) => fields.map((f) => [e, f])))(
    "names %s.%s",
    (entity, field) => expect(texts(locale).field(field, entity)).not.toBe(field),
  );
});

// English names can be the same as the API's ("Product"), so only Arabic proves a translation.
it.each(catalogEntities)("names the catalogue entity %s", (entity) =>
  expect(texts().entity(entity)).not.toBe(entity),
);

/** Every field a coupon writes to the log (012). */
const couponFields =
  "name code codePrefix codesCount titleAr titleEn descriptionAr descriptionEn type value maxDiscount minSubtotal minItems startsAt endsAt usageLimit perCustomerLimit firstOrderOnly excludeSaleItems scope categoryIds productIds excludedProductIds onlyChosenCustomers customersChangedAt isActive archivedAt".split(
    " ",
  );

describe("coupons", () => {
  it.each(couponFields)("names %s in both languages", (field) => {
    expect(texts().entity("Coupon")).toBe("كوبون");
    for (const locale of ["ar", "en"] as const)
      expect(texts(locale).field(field, "Coupon")).not.toBe(field);
  });

  it("says what a coupon gives and when, in words", () => {
    const { value } = texts();
    expect(value("type", "FreeShipping", "Coupon")).toBe("شحن مجاني");
    expect(value("scope", "Categories", "Coupon")).toBe("أقسام محددة");
    expect(value("isActive", true, "Coupon")).toBe("مفعّل");
    expect(value("isActive", false, "Coupon")).toBe("موقوف");
    expect(value("firstOrderOnly", true, "Coupon")).toBe("نعم");
    expect(value("perCustomerLimit", null, "Coupon")).toBe("—");
    expect(value("maxDiscount", 300, "Coupon")).toMatch(/^٣٠٠\sج.م$/);
    expect(texts("en").value("startsAt", "2026-03-31T22:00:00Z", "Coupon")).toBe(
      "1 April 2026 12:00 am",
    );
  });

  it("lists what was chosen", () => {
    expect(texts().value("productIds", "[12,15]", "Coupon")).toBe("١٢، ١٥");
    expect(texts("en").value("categoryIds", "[3]", "Coupon")).toBe("3");
    expect(texts().value("excludedProductIds", "[]", "Coupon")).toBe("—");
    expect(texts().isLatin("code")).toBe(true);
  });
});

/** Every field a decision on a review writes to the log (013). Hers are named without their value. */
describe("reviews", () => {
  it.each(["status", "rating", "comment", "displayName", "featuredAt", "internalNote"])(
    "names %s in both languages",
    (field) => {
      expect(texts().entity("Review")).toBe("تقييم");
      for (const locale of ["ar", "en"] as const)
        expect(texts(locale).field(field, "Review")).not.toBe(field);
    },
  );

  it("says the decision, and since when it is featured, in words", () => {
    expect(texts().value("status", "Declined", "Review")).toBe("مرفوض");
    expect(texts("en").value("status", "Pending", "Review")).toBe("Pending");
    expect(texts("en").value("featuredAt", "2026-12-25T10:00:00Z", "Review")).toBe(
      "25 December 2026 12:00 pm",
    );
    expect(texts().value("featuredAt", null, "Review")).toBe("—");
  });
});

/** Every field the staff's work on a message writes to the log (014). Hers are never in it. */
describe("messages", () => {
  it.each(["status", "readAt", "handledByAdminId", "internalNote"])(
    "names %s in both languages",
    (field) => {
      expect(texts().entity("ContactMessage")).toBe("رسالة");
      for (const locale of ["ar", "en"] as const)
        expect(texts(locale).field(field, "ContactMessage")).not.toBe(field);
    },
  );

  it("names the admin who has it, and gives the number of one it does not know", () => {
    const { value } = texts("ar", [{ id: 7, fullName: "ندى سامي" }]);
    expect(value("handledByAdminId", 7, "ContactMessage")).toBe("ندى سامي");
    expect(value("handledByAdminId", 8, "ContactMessage")).toBe("٨");
    expect(value("handledByAdminId", null, "ContactMessage")).toBe("—");
  });

  it("says the status and the first reading in words", () => {
    expect(texts().value("status", "InProgress", "ContactMessage")).toBe("قيد المتابعة");
    expect(texts("en").value("status", "Spam", "ContactMessage")).toBe("Spam");
    expect(texts("en").value("readAt", "2026-12-26T10:00:00Z", "ContactMessage")).toBe(
      "26 December 2026 12:00 pm",
    );
  });
});

describe("catalogue values", () => {
  it("shows prices with their currency and the status in words", () => {
    const { value } = texts("en");
    expect(value("price", 1250, "Product")).toBe("1,250 EGP");
    expect(value("costPrice", null, "Product")).toBe("—");
    expect(value("status", "Archived", "Product")).toBe("Archived");
    expect(texts().value("status", "Active", "Product")).toBe("منشور");
    expect(value("group", "Shoes", "Size")).toBe("Shoes");
    expect(value("newUntil", "2027-01-15", "Product")).toBe("15 January 2027");
  });

  it("uses words for being on in categories, lookups and variants", () => {
    const { value } = texts();
    expect(value("isActive", false, "Category")).toBe("مخفي");
    expect(value("isActive", true, "Color")).toBe("ظاهر");
    expect(value("isActive", false, "ProductVariant")).toBe("متوقف");
  });

  it("sums up a size guide table instead of printing it", () => {
    const table = JSON.stringify({
      columns: Array.from({ length: 6 }, (_, i) => ({ headerAr: `ع${i}`, headerEn: `C${i}` })),
      rows: Array.from({ length: 12 }, () => Array.from({ length: 6 }, () => "100")),
    });
    expect(texts("en").value("table", table, "SizeGuide")).toBe("12 rows × 6 columns");
    expect(texts().value("table", table, "SizeGuide")).toBe("١٢ صفاً × ٦ أعمدة");
  });

  it("shows a long rich description as cut text", () => {
    const html = `<h2>عن القطعة</h2><ul>${"<li>قماش ناعم</li>".repeat(100)}</ul>`;
    const shown = texts().value("descriptionHtmlAr", html, "Product");
    expect(shown).not.toContain("<");
    expect(shown.length).toBeLessThanOrEqual(longValue + 1);
  });

  it("shows SKUs and slugs left to right", () => {
    const entry = {
      id: 2,
      createdAt: "2026-12-18T10:00:00Z",
      category: "Change",
      action: "Updated",
      entityType: "ProductVariant",
      entityId: "7",
      adminName: "خديجة",
      ip: null,
      changes: { sku: { old: null, new: "DK-12-BLK-M" } },
    } as unknown as Entry;
    render(
      <NextIntlClientProvider locale="ar" messages={ar}>
        <AuditTable entries={[entry]} admins={[]} />
      </NextIntlClientProvider>,
    );
    expect(screen.getByText("DK-12-BLK-M")).toHaveAttribute("dir", "ltr");
  });
});

it("names the exported report, grouping and days in the audit log", () => {
  const t = texts();
  expect(t.action("ReportExported")).toBe("تم تصدير تقرير");
  expect(t.entity("Report")).toBe("تقرير");
  expect(t.field("count", "Report")).toBe("عدد الصفوف");
  expect(t.value("report", "Sales", "Report")).toBe("المبيعات");
  expect(t.value("groupBy", "Week", "Report")).toBe("الأسبوع");
  expect(t.value("from", "2026-01-03", "Report")).toContain("يناير");
});

it("says what happened to a customer or her data, without naming her", () => {
  const t = texts();
  expect(t.action("CustomerBlocked")).toBe("حظر عميلة");
  expect(t.action("CustomerUnblocked")).toBe("إلغاء حظر عميلة");
  expect(t.action("CustomersExported")).toBe("تم تصدير العملاء");
  expect(t.entity("Customer")).toBe("عميلة");
  expect(t.field("count", "Customer")).toBe("عدد الصفوف");
  expect(entityTypes).toContain("Customer");
});

it("names the step of a WhatsApp resend in the order log", () => {
  const ar = texts();
  expect(ar.action("OrderMessageResent")).toBe("إعادة إرسال رسالة واتساب");
  expect(ar.field("type", "Order")).toBe("الرسالة");
  expect(ar.value("type", "Placed", "Order")).toBe("تم إرسال الطلب");
  expect(ar.value("type", "Shipped", "Order")).toBe("خرج للتوصيل");
  expect(texts("en").action("OrderMessageResent")).toBe("WhatsApp message sent again");
});

it("says that a session was ended, without naming the device", () => {
  expect(texts().action("SessionEnded")).toBe("إنهاء جلسة");
  expect(texts("en").action("SessionEnded")).toBe("Session ended");
});
