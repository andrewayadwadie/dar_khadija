import { ApiProvider } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it } from "vitest";
import enMessages from "../../../../../../../../packages/i18n/src/messages/en.json";
import messages from "../../../../../../../../packages/i18n/src/messages/ar.json";
import { ToastProvider } from "@/components/ToastProvider";
import { latin } from "@/lib/latin";
import { type AdminSettings, reorderWithin, type GovernorateRow, toRequest } from "./shipping";
import { ShippingTab } from "./ShippingTab";

const t = messages.dashboard.store;
const names = [
  { nameAr: "القاهرة", nameEn: "Cairo" },
  { nameAr: "الجيزة", nameEn: "Giza" },
  { nameAr: "الإسكندرية", nameEn: "Alexandria" },
];

const savedShipping = (): AdminSettings["shipping"] => ({
  freeShippingThreshold: 1500,
  lowStockThreshold: 5,
  maxOrderTotal: 20000,
  maxOpenOrders: 3,
  returnSummaryAr: null,
  returnSummaryEn: null,
  governorates: names.map((name, index) => ({
    id: index + 1,
    ...name,
    shippingFee: index === 0 ? 50 : null,
    deliveryDaysMin: index === 0 ? 1 : null,
    deliveryDaysMax: index === 0 ? 2 : null,
    isActive: index === 0,
    displayOrder: index + 1,
  })),
  version: 2,
  savedAt: null,
  savedBy: null,
});

let stored: AdminSettings;
let saves: ReturnType<typeof toRequest>[];
let answer: Response | null;
let closeTab: () => void;

beforeEach(async () => {
  stored = { shipping: savedShipping() } as AdminSettings;
  saves = [];
  answer = null;
  closeTab = (await openTab()).unmount;
});

async function openTab(locale: "ar" | "en" = "ar") {
  const view = render(
    <NextIntlClientProvider locale={locale} messages={locale === "ar" ? messages : enMessages}>
      <LocaleProvider locale={locale}>
        <ToastProvider>
          <ApiProvider
            baseUrl="https://api.test"
            fetch={async (request) => {
              if (request.method !== "PUT") return Response.json(stored);
              const body = (await request.json()) as ReturnType<typeof toRequest> & {
                returnSummaryAr?: string | null;
                returnSummaryEn?: string | null;
              };
              saves.push(body);
              if (answer) return answer;
              stored = {
                ...stored,
                shipping: {
                  ...stored.shipping,
                  ...body,
                  governorates: stored.shipping.governorates,
                  version: body.version + 1,
                },
              };
              return Response.json(stored);
            }}
          >
            <ShippingTab />
          </ApiProvider>
        </ToastProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
  await screen.findByRole("group", { name: locale === "ar" ? "القاهرة" : "Cairo" });
  return view;
}

const row = (name: string) => screen.getByRole("group", { name });
const fee = (name: string) => screen.getByLabelText(`سعر الشحن إلى ${name} بالجنيه`);
const save = () => userEvent.click(screen.getByRole("button", { name: t.bar.save }));

it("shows the saved numbers in Arabic digits", () => {
  expect(fee("القاهرة")).toHaveValue("٥٠");
  expect(screen.getByLabelText(t.shipping.freeShipping)).toHaveValue("١٥٠٠");
  expect(within(row("القاهرة")).getByRole("switch")).toBeChecked();
});

it("refuses to make a governorate available without a fee and days, and says why", async () => {
  await userEvent.click(within(row("الجيزة")).getByRole("switch"));

  expect(within(row("الجيزة")).getByRole("switch")).not.toBeChecked();
  expect(row("الجيزة")).toHaveTextContent(t.shipping.neededToActivate);
  expect(fee("الجيزة")).toHaveFocus();
  expect(fee("الجيزة")).toHaveAttribute("aria-invalid", "true");
});

it("sets one fee and delivery time for the selected governorates", async () => {
  await userEvent.click(screen.getByRole("checkbox", { name: "اختيار الجيزة" }));
  await userEvent.click(screen.getByRole("checkbox", { name: "اختيار الإسكندرية" }));
  const shared = screen.getByRole("group", { name: "محافظتان محددتان" });
  await userEvent.type(within(shared).getByLabelText(t.shipping.sharedFee), "٦٥");
  await userEvent.type(within(shared).getByLabelText(t.shipping.sharedDaysMin), "2");
  await userEvent.type(within(shared).getByLabelText(t.shipping.sharedDaysMax), "4");
  await userEvent.click(within(shared).getByRole("button", { name: t.shipping.apply }));

  expect(fee("الجيزة")).toHaveValue("٦٥");
  expect(fee("الإسكندرية")).toHaveValue("٦٥");
  expect(fee("القاهرة")).toHaveValue("٥٠");
  await userEvent.click(within(row("الجيزة")).getByRole("switch"));
  await save();

  expect(saves).toHaveLength(1);
  expect(saves[0]?.governorates[1]).toEqual({
    id: 2,
    shippingFee: 65,
    deliveryDaysMin: 2,
    deliveryDaysMax: 4,
    isActive: true,
  });
  expect(saves[0]?.version).toBe(2);
});

it("refuses a low-stock threshold outside 1 to 50 before sending", async () => {
  const field = screen.getByLabelText(t.shipping.lowStock);
  await userEvent.clear(field);
  await userEvent.type(field, "٥١");
  await save();

  expect(saves).toHaveLength(0);
  expect(field).toHaveAccessibleDescription("اكتبي رقماً صحيحاً من ١ إلى ٥٠.");
});

it("saves both order limits, and an empty maximum means none", async () => {
  const total = screen.getByLabelText(t.shipping.maxOrderTotal);
  const open = screen.getByLabelText(t.shipping.maxOpenOrders);
  expect(total).toHaveValue("٢٠٠٠٠");
  expect(open).toHaveValue("٣");
  expect(open).toHaveAccessibleDescription(/من ١ إلى ٢٠/);

  await userEvent.clear(total);
  await userEvent.type(total, "٧٬٥٠٠");
  await userEvent.clear(open);
  await userEvent.type(open, "5");
  await save();
  await waitFor(() => expect(stored.shipping.version).toBe(3));
  expect(saves[0]).toMatchObject({ maxOrderTotal: 7500, maxOpenOrders: 5 });

  await userEvent.clear(total);
  await save();
  await waitFor(() => expect(saves).toHaveLength(2));
  expect(saves[1]).toMatchObject({ maxOrderTotal: null, maxOpenOrders: 5 });
});

it("refuses order limits outside their range before sending", async () => {
  const total = screen.getByLabelText(t.shipping.maxOrderTotal);
  const open = screen.getByLabelText(t.shipping.maxOpenOrders);
  await userEvent.clear(total);
  await userEvent.type(total, "0");
  await userEvent.clear(open);
  await userEvent.type(open, "٢١");
  await save();

  expect(saves).toHaveLength(0);
  expect(total).toHaveAccessibleDescription(t.shipping.thresholdInvalid);
  expect(open).toHaveAccessibleDescription("اكتبي رقماً صحيحاً من ١ إلى ٢٠.");
});

it("marks the row that the API refused, by its place in the list", async () => {
  answer = Response.json(
    {
      code: "GOVERNORATE_INCOMPLETE",
      status: 400,
      errors: { "governorates[2].shippingFee": ["Needed before the governorate can be active."] },
    },
    { status: 400 },
  );
  await userEvent.clear(screen.getByLabelText(t.shipping.freeShipping));
  await save();

  expect(saves).toHaveLength(1);
  expect(saves[0]?.freeShippingThreshold).toBeNull();
  expect(fee("الإسكندرية")).toHaveAttribute("aria-invalid", "true");
  expect(row("الإسكندرية")).toHaveTextContent(t.invalid);
});

it("saves both summaries, reloads them in either interface and clears one language", async () => {
  const arabic = screen.getByRole("textbox", { name: "ملخص الاسترجاع بالعربية" });
  const english = screen.getByRole("textbox", { name: "ملخص الاسترجاع بالإنجليزية" });
  expect(arabic).toHaveAttribute("dir", "rtl");
  expect(english).toHaveAttribute("dir", "ltr");

  await userEvent.type(arabic, "  خلال أسبوع  ");
  await userEvent.type(english, "One week");
  expect(screen.getByText("٨ / ٣٠٠")).toBeInTheDocument();
  await save();
  await waitFor(() => expect(stored.shipping.version).toBe(3));
  expect(saves[0]).toMatchObject({
    returnSummaryAr: "خلال أسبوع",
    returnSummaryEn: "One week",
    version: 2,
  });

  closeTab();
  const englishTab = await openTab("en");
  const reopenedAr = screen.getByRole("textbox", { name: "Arabic return summary" });
  const reopenedEn = screen.getByRole("textbox", { name: "English return summary" });
  expect(reopenedAr).toHaveValue("خلال أسبوع");
  expect(reopenedEn).toHaveValue("One week");
  expect(reopenedEn).toHaveAttribute("dir", "ltr");
  expect(screen.getByText("8 / 300")).toBeInTheDocument();
  await userEvent.clear(reopenedAr);
  await userEvent.click(screen.getByRole("button", { name: enMessages.dashboard.store.bar.save }));
  await waitFor(() => expect(stored.shipping.version).toBe(4));
  expect(saves[1]).toMatchObject({
    returnSummaryAr: null,
    returnSummaryEn: "One week",
    version: 3,
  });

  englishTab.unmount();
  await openTab();
  expect(screen.getByRole("textbox", { name: "ملخص الاسترجاع بالعربية" })).toHaveValue("");
  expect(screen.getByRole("textbox", { name: "ملخص الاسترجاع بالإنجليزية" })).toHaveValue(
    "One week",
  );
});

it("shows a localized error and counter for a summary of 301 characters", async () => {
  const field = screen.getByRole("textbox", { name: "ملخص الاسترجاع بالعربية" });
  await userEvent.click(field);
  await userEvent.paste("أ".repeat(301));
  expect(screen.getByText("٣٠١ / ٣٠٠")).toBeInTheDocument();
  await save();
  expect(saves).toHaveLength(0);
  expect(field).toHaveAccessibleDescription(/٣٠٠ حرف/);
});

describe("helpers", () => {
  it("reads Arabic digits and separators", () => {
    expect(latin(" ١٬٥٠٠٫٥ ")).toBe("1500.5");
    expect(latin("1,500")).toBe("1500");
  });

  it("puts reordered rows back in the places they held", () => {
    const rows = [1, 2, 3, 4].map((id) => ({ id }) as GovernorateRow);
    const [, second, , fourth] = rows as [
      GovernorateRow,
      GovernorateRow,
      GovernorateRow,
      GovernorateRow,
    ];
    const moved = reorderWithin(rows, [fourth, second]);
    expect(moved.map(({ id }) => id)).toEqual([1, 4, 3, 2]);
  });
});
