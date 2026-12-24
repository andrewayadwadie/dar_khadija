import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import ar from "../../../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../../../packages/i18n/src/messages/en.json";
import {
  couponSchema,
  type CouponValues,
  type CouponView,
  emptyCoupon,
  fieldOf,
  toBody,
  toCopy,
  toValues,
} from "./coupon-form";

const opened = new Date("2026-04-01T08:30:00Z");
const product = (id: number) => ({ id, nameAr: "عباية", nameEn: "Abaya", isDeleted: false });
const good: CouponValues = {
  ...emptyCoupon(opened),
  code: "EID20",
  name: "عيد الفطر",
  value: "20",
};

/** What the form says, by field. */
function mistakes(changes: Partial<CouponValues>, locale: "ar" | "en" = "ar") {
  const t = createTranslator({
    locale,
    messages: locale === "ar" ? ar : en,
    namespace: "dashboard.coupons.errors",
  });
  const num = (value: number) =>
    new Intl.NumberFormat(locale === "ar" ? "ar-EG" : "en-EG").format(value);
  const read = couponSchema(t, num).safeParse({ ...good, ...changes });
  return Object.fromEntries(
    (read.error?.issues ?? []).map(({ path, message }) => [path.join("."), message]),
  );
}

it("starts with what most coupons need", () => {
  expect(emptyCoupon(opened)).toMatchObject({
    type: "Percentage",
    scope: "All",
    perCustomerLimit: "1",
    usageLimit: "",
    startsAt: "2026-04-01T10:30",
    endsAt: "",
    isActive: true,
  });
  expect(mistakes({})).toEqual({});
});

describe("the rules of the server", () => {
  it("asks for a code and a name", () => {
    expect(mistakes({ code: " ", name: " " })).toEqual({
      code: "اكتبي الكود أو اضغطي «إنشاء كود».",
      name: "اكتبي اسماً للكوبون.",
    });
    for (const code of ["AB", "عيد20", "EID_20", "EID,20", "A".repeat(31)]) {
      expect(mistakes({ code })).toHaveProperty("code");
    }
    // What the server writes for her is no mistake: small letters, Arabic digits and spaces.
    for (const code of ["eid20", "EID٢٠", " EID 20 ", "DK–7KQ4M2"]) {
      expect(mistakes({ code })).toEqual({});
    }
  });

  it("takes a whole percentage from 1 to 100", () => {
    for (const value of ["", "0", "120", "12.5", "x"]) {
      expect(mistakes({ value }), value).toEqual({
        value: "النسبة يجب أن تكون بين ١ و١٠٠.",
      });
    }
    expect(mistakes({ value: "120" }, "en")).toEqual({
      value: "Percentage must be between 1 and 100.",
    });
    for (const value of ["1", "100", "٢٠"]) expect(mistakes({ value }), value).toEqual({});
  });

  it("takes whole pounds for a fixed amount, and no value for free shipping", () => {
    expect(mistakes({ type: "FixedAmount", value: "150.5" })).toHaveProperty("value");
    expect(mistakes({ type: "FixedAmount", value: "1000001" })).toHaveProperty("value");
    expect(mistakes({ type: "FixedAmount", value: "1,500" })).toEqual({});
    expect(mistakes({ type: "FreeShipping", value: "" })).toEqual({});
  });

  it("looks at the maximum only for a percentage", () => {
    expect(mistakes({ maxDiscount: "0" })).toHaveProperty("maxDiscount");
    expect(mistakes({ type: "FixedAmount", maxDiscount: "0" })).toEqual({});
  });

  it("takes limits and minimums over 0, or none", () => {
    for (const field of ["minSubtotal", "minItems", "usageLimit", "perCustomerLimit"] as const) {
      expect(mistakes({ [field]: "0" }), field).toHaveProperty(field);
      expect(mistakes({ [field]: "2.5" }), field).toHaveProperty(field);
      expect(mistakes({ [field]: "" }), field).toEqual({});
    }
  });

  it("wants the end after the start", () => {
    expect(mistakes({ startsAt: "" })).toEqual({ startsAt: "اختاري موعد البداية." });
    for (const endsAt of ["2026-04-01T10:30", "2026-03-31T10:30"]) {
      expect(mistakes({ endsAt })).toEqual({ endsAt: "اختاري نهاية بعد البداية." });
    }
    expect(mistakes({ endsAt: "2026-04-01T10:31" })).toEqual({});
  });

  it("wants something chosen in a narrower scope, and looks only at that scope", () => {
    expect(mistakes({ scope: "Categories" })).toEqual({
      categoryIds: "اختاري قسماً واحداً على الأقل.",
    });
    expect(mistakes({ scope: "Products" })).toEqual({
      products: "اختاري منتجاً واحداً على الأقل.",
    });
    expect(mistakes({ scope: "Categories", categoryIds: [3] })).toEqual({});
    expect(mistakes({ scope: "Products", products: [product(1)] })).toEqual({});
  });

  it("asks for a prefix and a number of codes instead of a code", () => {
    const batch = { codes: "Many", code: "", codePrefix: "rmd", codesCount: "٥٠" } as const;
    expect(mistakes(batch)).toEqual({});
    for (const codePrefix of ["", "R", "رمضان", "R".repeat(16)]) {
      expect(mistakes({ ...batch, codePrefix }), codePrefix).toEqual({
        codePrefix: "من ٢ إلى ١٥: حروف إنجليزية وأرقام وشرطات فقط.",
      });
    }
    for (const codesCount of ["", "0", "1001"]) {
      expect(mistakes({ ...batch, codesCount }), codesCount).toEqual({
        codesCount: "اكتبي رقماً من ١ إلى ١٬٠٠٠.",
      });
    }
    // The limit of a batch is its number of codes; what she typed for one code is not looked at.
    expect(mistakes({ ...batch, usageLimit: "0" })).toEqual({});
  });

  it("wants someone chosen when only chosen customers may use it", () => {
    expect(mistakes({ onlyChosenCustomers: true })).toEqual({
      customers: "اختاري عميلة واحدة على الأقل.",
    });
    const customers = [{ id: 5, name: "منى" }];
    expect(mistakes({ onlyChosenCustomers: true, customers })).toEqual({});
  });

  it("takes a title and a description in both languages or in neither", () => {
    expect(mistakes({ titleAr: "عيد سعيد", descriptionEn: "On everything" })).toEqual({
      titleEn: "اكتبيه باللغتين، أو اتركيه فارغاً فيهما.",
      descriptionAr: "اكتبيه باللغتين، أو اتركيه فارغاً فيهما.",
    });
    expect(mistakes({ titleAr: "عيد", titleEn: "x".repeat(101) })).toEqual({
      titleEn: "النص أطول من ١٠٠ حرفاً.",
    });
  });
});

describe("what is sent", () => {
  it("reads her numbers and Cairo's clock", () => {
    const body = toBody({
      ...good,
      code: " eid٢٠ ",
      value: "٢٠",
      maxDiscount: "300",
      minSubtotal: "١٬٠٠٠",
      startsAt: "2026-04-01T00:00",
      endsAt: "2026-05-05T23:59",
      usageLimit: "500",
    });
    expect(body).toMatchObject({
      code: "EID20",
      value: 20,
      maxDiscount: 300,
      minSubtotal: 1000,
      minItems: null,
      // Egypt's summer time starts between the two.
      startsAt: "2026-03-31T22:00:00.000Z",
      endsAt: "2026-05-05T20:59:00.000Z",
      usageLimit: 500,
      perCustomerLimit: 1,
      titleAr: null,
    });
  });

  it("leaves out what the form no longer shows", () => {
    const filled = {
      ...good,
      maxDiscount: "300",
      categoryIds: [3],
      products: [product(1)],
      excludedProducts: [product(2)],
    };
    expect(toBody({ ...filled, type: "FreeShipping" })).toMatchObject({
      value: null,
      maxDiscount: null,
      categoryIds: [],
      productIds: [],
      excludedProductIds: [2],
    });
    expect(toBody({ ...filled, type: "FixedAmount", scope: "Categories" })).toMatchObject({
      value: 20,
      maxDiscount: null,
      categoryIds: [3],
      productIds: [],
      excludedProductIds: [2],
    });
    expect(toBody({ ...filled, scope: "Products" })).toMatchObject({
      categoryIds: [],
      productIds: [1],
      excludedProductIds: [],
    });
    const customers = [{ id: 5, name: "منى" }];
    expect(toBody({ ...good, customers })).toMatchObject({
      onlyChosenCustomers: false,
      customerIds: [],
    });
    expect(toBody({ ...good, onlyChosenCustomers: true, customers }).customerIds).toEqual([5]);
  });

  it("sends either one code, or a prefix and how many", () => {
    const typed = { ...good, codePrefix: " rmd ", codesCount: "٥٠", usageLimit: "10" };
    expect(toBody(typed)).toMatchObject({ code: "EID20", usageLimit: 10 });
    expect(toBody(typed)).not.toHaveProperty("codePrefix");
    expect(toBody({ ...typed, codes: "Many" })).toMatchObject({
      code: null,
      codePrefix: "RMD",
      codesCount: 50,
      usageLimit: null,
    });
  });
});

const view: CouponView = {
  id: 7,
  name: "عيد",
  code: "EID20",
  codePrefix: null,
  codesCount: 1,
  titleAr: null,
  titleEn: null,
  descriptionAr: null,
  descriptionEn: null,
  type: "Percentage",
  value: 20,
  maxDiscount: 300,
  minSubtotal: null,
  minItems: null,
  startsAt: "2026-03-31T22:00:00Z",
  endsAt: "2026-05-05T20:59:00Z",
  usageLimit: 500,
  perCustomerLimit: null,
  firstOrderOnly: true,
  excludeSaleItems: false,
  scope: "Categories",
  categories: [
    {
      id: 3,
      nameAr: "فساتين",
      nameEn: "Dresses",
      parentNameAr: null,
      parentNameEn: null,
      isDeleted: false,
    },
  ],
  products: [],
  excludedProducts: [product(2)],
  onlyChosenCustomers: false,
  customers: [],
  isActive: true,
  status: "Scheduled",
  uses: 0,
  isUsed: false,
  version: "00000000000007D1",
};

it("shows a saved coupon as she typed it, with Cairo's clock", () => {
  const values = toValues(view, opened);
  expect(values).toMatchObject({
    value: "20",
    minSubtotal: "",
    startsAt: "2026-04-01T00:00",
    endsAt: "2026-05-05T23:59",
    perCustomerLimit: "",
    categoryIds: [3],
    excludedProducts: [product(2)],
  });
  expect(toBody(values)).toMatchObject({
    startsAt: "2026-03-31T22:00:00.000Z",
    endsAt: "2026-05-05T20:59:00.000Z",
  });
  expect(toValues(null, opened)).toEqual(emptyCoupon(opened));
});

describe("a copy", () => {
  it("has every rule, but no code, and is switched off", () => {
    expect(toCopy(view, opened)).toEqual({ ...toValues(view, opened), code: "", isActive: false });
  });

  it("of a batch keeps the prefix and the number", () => {
    const batch = { ...view, code: null, codePrefix: "RMD", codesCount: 50, usageLimit: null };
    expect(toCopy(batch, opened)).toMatchObject({
      codes: "Many",
      codePrefix: "RMD",
      codesCount: "50",
      isActive: false,
    });
  });

  it("leaves out what was deleted, which the server would refuse", () => {
    const [category] = view.categories;
    const gone = { ...product(9), isDeleted: true };
    const copy = toCopy(
      {
        ...view,
        categories: category ? [category, { ...category, id: 4, isDeleted: true }] : [],
        products: [gone],
        excludedProducts: [product(2), gone],
      },
      opened,
    );
    expect(copy.categoryIds).toEqual([3]);
    expect(copy.products).toEqual([]);
    expect(copy.excludedProducts).toEqual([product(2)]);
  });
});

it("finds the field that the server means", () => {
  expect(fieldOf("productIds")).toBe("products");
  expect(fieldOf("excludedProductIds")).toBe("excludedProducts");
  expect(fieldOf("customerIds")).toBe("customers");
  expect(fieldOf("categoryIds[0]")).toBe("categoryIds");
  expect(fieldOf("endsAt")).toBe("endsAt");
});
