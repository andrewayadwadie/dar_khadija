import { LocaleProvider } from "@dar-khadija/ui";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import ar from "../../../../../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../../../../../packages/i18n/src/messages/en.json";
import { DetailsTabs, type ProductDetails } from "./DetailsTabs";
import { SizeGuideDrawer } from "./SizeGuideDrawer";

const tAr = createTranslator({
  locale: "ar",
  messages: ar,
  namespace: "storefront.product.details",
});
const tEn = createTranslator({
  locale: "en",
  messages: en,
  namespace: "storefront.product.details",
});

const guide = {
  title: "مقاسات الفساتين",
  notes: "قيسي تحت الذراع",
  table: { columns: ["المقاس", "الصدر"], rows: [["S", "86"]] },
};

const product: ProductDetails = {
  descriptionHtml: "<p>قماش <strong>ناعم</strong></p>",
  material: "حرير",
  care: "غسيل يدوي",
  fit: "واسع",
  modelInfo: "ترتدي المقاس الصغير",
  season: "الصيف",
  occasions: ["سهرة"],
  sizeGuide: guide,
  delivery: { minDays: 2, maxDays: 5 },
  returnSummary: "استرجاع خلال أسبوع",
  returnPolicyUrl: "/ar/policies/returns",
};

function renderProduct(children: ReactNode) {
  return render(
    <NextIntlClientProvider locale="ar" messages={ar} timeZone="Africa/Cairo">
      <LocaleProvider locale="ar">{children}</LocaleProvider>
    </NextIntlClientProvider>,
  );
}

it("uses tabs from md and the same sections in the mobile accordion", async () => {
  renderProduct(<DetailsTabs product={product} locale="ar" t={tAr} />);
  const list = screen.getByRole("tablist");
  expect(list.parentElement?.parentElement).toHaveClass("hidden", "md:block");
  const tabs = within(list).getAllByRole("tab");
  const details = screen.getByRole("button", { name: "التفاصيل" });
  expect(details.closest(".md\\:hidden")).not.toBeNull();
  expect(tabs.map((tab) => tab.textContent)).toEqual([
    "التفاصيل",
    "المقاس والملاءمة",
    "التوصيل والاسترجاع",
  ]);

  tabs[0]?.focus();
  await userEvent.keyboard("{ArrowLeft}");
  expect(tabs[1]).toHaveFocus();
  expect(tabs[1]).toHaveAttribute("aria-selected", "true");
  expect(
    within(screen.getByRole("tabpanel")).getByRole("columnheader", { name: "الصدر" }),
  ).toBeVisible();
  await userEvent.keyboard("{ArrowLeft}");
  const delivery = within(screen.getByRole("tabpanel"));
  expect(delivery.getByText("يصلكِ خلال ٢–٥ أيام")).toBeVisible();
  expect(delivery.getByText("استرجاع خلال أسبوع")).toBeVisible();
  expect(delivery.getByRole("link", { name: "اقرئي السياسة كاملة" })).toHaveAttribute(
    "href",
    "/ar/policies/returns",
  );

  await userEvent.click(details);
  expect(details).toHaveAttribute("aria-expanded", "true");
  const panel = document.getElementById(details.getAttribute("aria-controls") ?? "");
  if (!panel) throw new Error("The Details button should control a panel");
  expect(panel).toBeVisible();
  expect(within(panel).getByText("ناعم", { selector: "strong" })).toBeVisible();
  expect(screen.getByRole("button", { name: "المقاس والملاءمة" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "التوصيل والاسترجاع" })).toBeInTheDocument();
});

it("leaves empty sections out of both controls", () => {
  renderProduct(
    <DetailsTabs
      locale="ar"
      t={tAr}
      product={{
        ...product,
        sizeGuide: null,
        delivery: null,
        returnSummary: null,
        returnPolicyUrl: null,
      }}
    />,
  );
  expect(screen.getAllByRole("tab")).toHaveLength(1);
  expect(screen.getAllByRole("button")).toHaveLength(1);
});

it("renders the details controls in English with the English translator", () => {
  render(
    <LocaleProvider locale="en">
      <DetailsTabs product={product} locale="en" t={tEn} />
    </LocaleProvider>,
  );
  expect(screen.getByRole("tab", { name: "Delivery & returns" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Delivery & returns" })).toBeInTheDocument();
});

it("opens the drawer with a table and localized headers and notes", async () => {
  const showModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value: vi.fn(function (this: HTMLDialogElement) {
      this.open = true;
    }),
  });

  try {
    renderProduct(<SizeGuideDrawer guide={guide} />);
    await userEvent.click(screen.getByRole("button", { name: "دليل المقاسات" }));

    const drawer = within(screen.getByRole("dialog", { name: "دليل المقاسات" }));
    const table = within(drawer.getByRole("table", { name: guide.title }));
    expect(table.getByRole("columnheader", { name: "المقاس" })).toHaveAttribute("scope", "col");
    expect(table.getByRole("rowheader", { name: "S" })).toHaveAttribute("scope", "row");
    expect(drawer.getByText(guide.notes)).toBeVisible();
  } finally {
    if (showModal) Object.defineProperty(HTMLDialogElement.prototype, "showModal", showModal);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  }
});
