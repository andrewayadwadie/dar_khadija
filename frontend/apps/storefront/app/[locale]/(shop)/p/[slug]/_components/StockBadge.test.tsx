import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, expect, it, vi } from "vitest";
import type { AddOutcome, AddToBag as AddRequest } from "@/lib/shop/shopStore";
import type { VariantRow } from "@/lib/variants";
import ar from "../../../../../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../../../../../packages/i18n/src/messages/en.json";
import { AddToBag } from "./AddToBag";
import { LiveProductSelectionProvider } from "./LiveProductSelectionProvider";
import { PriceBlock } from "./PriceBlock";
import { ProductSelectionProvider } from "./selection";
import { StockBadge, type StockBadgeProps } from "./StockBadge";
import { VariantSelector } from "./VariantSelector";

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn() }),
}));

const add = vi.hoisted(() => vi.fn<(request: AddRequest) => Promise<AddOutcome>>());
vi.mock("@/lib/shop/ShopProvider", () => ({ useAddToCart: () => add }));

afterEach(() => {
  add.mockReset();
  vi.unstubAllGlobals();
});

const sizes = [
  { id: 1, code: "S" },
  { id: 2, code: "M" },
];
const available = sizes.map(({ id }): VariantRow => ({
  id,
  colorId: null,
  sizeId: id,
  stock: "inStock",
}));

function renderBadge(props: Omit<StockBadgeProps, "locale">, locale: "ar" | "en" = "ar") {
  render(
    <NextIntlClientProvider
      locale={locale}
      messages={locale === "ar" ? ar : en}
      timeZone="Africa/Cairo"
    >
      <StockBadge {...props} locale={locale} />
    </NextIntlClientProvider>,
  );
}

function renderPriceBlock(searchParams = "") {
  const rows = available.map((row): VariantRow => ({
    ...row,
    stock: "low",
    lowStockCount: row.id + 1,
  }));
  render(
    <NextIntlClientProvider locale="ar" messages={ar} timeZone="Africa/Cairo">
      <NuqsTestingAdapter searchParams={searchParams}>
        <ProductSelectionProvider productId={42} colors={[]} sizes={sizes} rows={rows}>
          <PriceBlock locale="ar" amount={500} />
        </ProductSelectionProvider>
      </NuqsTestingAdapter>
    </NextIntlClientProvider>,
  );
}

it("shows product availability without a count when no variant is chosen", () => {
  renderPriceBlock();
  expect(screen.getByText("متوفر")).toHaveClass("text-success");
  expect(screen.queryByText(/بقي/)).not.toBeInTheDocument();
});

it("shows only the chosen variant's low-stock count next to the price", () => {
  renderPriceBlock("?size=M");
  expect(screen.getByRole("status")).toHaveTextContent("بقي ٣ قطع فقط");
});

it.each([
  [1, "بقيت قطعة واحدة فقط"],
  [2, "بقيت قطعتان فقط"],
  [3, "بقي ٣ قطع فقط"],
  [10, "بقي ١٠ قطع فقط"],
  [11, "بقي ١١ قطعة فقط"],
])("shows a localized warning for %s pieces in Arabic", (lowStockCount, label) => {
  renderBadge({ inStock: true, lowStockCount });
  expect(screen.getByText(label)).toHaveClass("text-warning");
});

it.each([
  [1, "Only 1 left"],
  [3, "Only 3 left"],
])("shows a localized warning for %s pieces in English", (lowStockCount, label) => {
  renderBadge({ inStock: true, lowStockCount }, "en");
  expect(screen.getByText(label)).toHaveClass("text-warning");
});

it("shows sold out when nothing is available", () => {
  renderBadge({ inStock: false });
  expect(screen.getByText("نفدت الكمية")).toHaveClass("text-danger");
});

function wireAvailability(rows: readonly VariantRow[]) {
  return Response.json({
    options: {
      colors: [],
      sizes: sizes.map((size) => ({
        ...size,
        available: rows.some((row) => row.sizeId === size.id && row.stock !== "out"),
      })),
    },
    variants: rows.map(({ id, colorId, sizeId, stock, lowStockCount }) => ({
      id,
      colorId,
      sizeId,
      inStock: stock !== "out",
      lowStockCount,
    })),
  });
}

function renderPurchase(rows: readonly VariantRow[]) {
  const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NextIntlClientProvider locale="ar" messages={ar} timeZone="Africa/Cairo">
      <QueryClientProvider client={query}>
        <NuqsTestingAdapter searchParams="?size=M">
          <LiveProductSelectionProvider
            locale="ar"
            productId={42}
            colors={[]}
            sizes={sizes}
            rows={rows}
          >
            <PriceBlock locale="ar" amount={500} />
            <VariantSelector locale="ar" />
            <AddToBag />
          </LiveProductSelectionProvider>
        </NuqsTestingAdapter>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

it("replaces Add with a disabled sold-out button when every variant is out", async () => {
  const rows = available.map((row): VariantRow => ({ ...row, stock: "out" }));
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => wireAvailability(rows)),
  );
  renderPurchase(rows);
  const soldOut = screen.getByRole("button", { name: "نفدت الكمية" });
  expect(soldOut).toBeDisabled();
  expect(screen.queryByRole("button", { name: "أضيفي إلى الحقيبة" })).not.toBeInTheDocument();
  await userEvent.click(soldOut);
  expect(add).not.toHaveBeenCalled();
});

it("disables Add and explains when server validation says the product is gone", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => wireAvailability(available)),
  );
  add.mockResolvedValueOnce("gone");
  renderPurchase(available);
  await userEvent.click(screen.getByRole("button", { name: "أضيفي إلى الحقيبة" }));
  expect(await screen.findByText("لم يعد هذا المنتج متاحاً")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "إغلاق" }));
  expect(screen.queryByText("لم يعد هذا المنتج متاحاً")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "أضيفي إلى الحقيبة" })).toBeDisabled();
  expect(add).toHaveBeenCalledExactlyOnceWith({
    productId: 42,
    variantId: 2,
    quantity: 1,
    atLeast: false,
  });
});

it("refreshes sizes and asks for another size when validation refuses a sold-out variant", async () => {
  const fetch = vi
    .fn(async () => wireAvailability(available))
    .mockImplementationOnce(async () => wireAvailability(available))
    .mockImplementationOnce(async () =>
      wireAvailability(available.map((row) => (row.id === 2 ? { ...row, stock: "out" } : row))),
    );
  vi.stubGlobal("fetch", fetch);
  add.mockResolvedValueOnce("refused");
  renderPurchase(available);
  await userEvent.click(screen.getByRole("button", { name: "أضيفي إلى الحقيبة" }));

  expect(await screen.findByText("اختاري المقاس")).toBeVisible();
  expect(screen.getByRole("radio", { name: "M, غير متوفر بهذا اللون" })).toBeDisabled();
  expect(screen.getByRole("radio", { name: "M, غير متوفر بهذا اللون" })).not.toBeChecked();
  expect(screen.getByRole("radio", { name: "S" })).toHaveFocus();
  expect(screen.getByText("متوفر")).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(add).toHaveBeenCalledExactlyOnceWith({
    productId: 42,
    variantId: 2,
    quantity: 1,
    atLeast: false,
  });
});
