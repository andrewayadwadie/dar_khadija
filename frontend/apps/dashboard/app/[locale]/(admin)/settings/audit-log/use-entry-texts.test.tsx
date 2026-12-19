import { render, renderHook, screen } from "@testing-library/react";
import { LocaleProvider } from "@dar-khadija/ui";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import ar from "../../../../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../../../../packages/i18n/src/messages/en.json";
import { AuditTable } from "./AuditTable";
import { type Entry, longValue, plainText, useEntryTexts } from "./use-entry-texts";

function texts(locale: "ar" | "en" = "ar") {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <NextIntlClientProvider locale={locale} messages={locale === "ar" ? ar : en}>
      <LocaleProvider locale={locale}>{children}</LocaleProvider>
    </NextIntlClientProvider>
  );
  return renderHook(() => useEntryTexts(), { wrapper }).result.current;
}

/** Every field the settings entities write to the log, from their audit entries. */
const settingsFields: [entity: string, field: string][] = [
  ["SiteSettings", "lowStockThreshold"],
  ["SiteSettings", "freeShippingThreshold"],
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
