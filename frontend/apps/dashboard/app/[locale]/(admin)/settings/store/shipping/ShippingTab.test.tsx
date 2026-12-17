import { ApiProvider } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it } from "vitest";
import messages from "../../../../../../../../packages/i18n/src/messages/ar.json";
import { ToastProvider } from "@/components/ToastProvider";
import {
  type AdminSettings,
  latin,
  reorderWithin,
  type GovernorateRow,
  toRequest,
} from "./shipping";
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

beforeEach(async () => {
  stored = { shipping: savedShipping() } as AdminSettings;
  saves = [];
  answer = null;
  render(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <LocaleProvider locale="ar">
        <ToastProvider>
          <ApiProvider
            baseUrl="https://api.test"
            fetch={async (request) => {
              if (request.method !== "PUT") return Response.json(stored);
              saves.push((await request.json()) as ReturnType<typeof toRequest>);
              return answer ?? Response.json(stored);
            }}
          >
            <ShippingTab />
          </ApiProvider>
        </ToastProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
  await screen.findByRole("group", { name: "القاهرة" });
});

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
