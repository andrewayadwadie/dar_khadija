import { LocaleProvider } from "@dar-khadija/ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ar from "../../../../../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../../../../../packages/i18n/src/messages/en.json";
import { fakeShopApi, refusals } from "@/lib/shop/fakeShopApi";
import { ShopProvider } from "@/lib/shop/ShopProvider";
import type { VariantRow } from "@/lib/variants";
import { AddToBag } from "./AddToBag";
import { ProductSelectionProvider } from "./selection";
import { VariantSelector } from "./VariantSelector";

vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn() }),
}));

const BLACK = 1;
const ROSE = 2;
const S = 10;
const M = 11;
const colors = [
  { id: BLACK, name: "Black", hex: "black" },
  { id: ROSE, name: "Rose", hex: "pink" },
];
const sizes = [
  { id: S, code: "S" },
  { id: M, code: "M" },
];
// Black S and M are sold out, rose S too; rose M is there.
const BLACK_S = 101;
const BLACK_M = 102;
const rows: VariantRow[] = [
  { id: BLACK_S, colorId: BLACK, sizeId: S, stock: "out" },
  { id: BLACK_M, colorId: BLACK, sizeId: M, stock: "out" },
  { id: 201, colorId: ROSE, sizeId: S, stock: "out" },
  { id: 202, colorId: ROSE, sizeId: M, stock: "inStock" },
];
const allOf = (stock: VariantRow["stock"]) => rows.map((row) => ({ ...row, stock }));

const refreshAvailability = vi.fn<() => Promise<readonly VariantRow[] | undefined>>();
let shop: ReturnType<typeof fakeShopApi>;
let user: ReturnType<typeof userEvent.setup>;

function start(options: Parameters<typeof fakeShopApi>[0] = {}) {
  shop = fakeShopApi(options);
}

function show({
  search = "?color=1&size=M",
  locale = "en" as "ar" | "en",
  options = rows as readonly VariantRow[],
} = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const page = (now: readonly VariantRow[]) => (
    <NextIntlClientProvider messages={{ ar, en }[locale]} locale={locale} timeZone="Africa/Cairo">
      <LocaleProvider locale={locale}>
        <QueryClientProvider client={client}>
          <NuqsTestingAdapter hasMemory searchParams={search}>
            <ShopProvider>
              <ProductSelectionProvider
                productId={7}
                colors={colors}
                sizes={sizes}
                rows={now}
                refreshAvailability={refreshAvailability}
              >
                <VariantSelector locale={locale} />
                <AddToBag name="Linen dress" price={{ locale, amount: 1295 }} />
              </ProductSelectionProvider>
            </ShopProvider>
          </NuqsTestingAdapter>
        </QueryClientProvider>
      </LocaleProvider>
    </NextIntlClientProvider>
  );
  const { rerender } = render(page(options));
  /** The page reads what is in stock again. */
  return (now: readonly VariantRow[]) => rerender(page(now));
}

/** The first one: the bar at the bottom repeats it, and is closed and hidden here. */
const button = (name = "Notify me") => screen.getByRole("button", { name });
const line = (text = "We’ll tell you on WhatsApp when it’s back") =>
  screen.findByText(text, { selector: "section:not([aria-hidden]) *, :not(section *)" });
const alertCalls = () =>
  shop.calls
    .filter(({ path }) => path.startsWith("/back-in-stock"))
    .map(({ method, path, body }) => ({ call: `${method} ${path}`, body }));
const dialog = () => screen.findByRole("dialog", { name: /Notify me|Enter the code/ });
const known = () =>
  waitFor(() => expect(shop.log()).toContain("GET /back-in-stock")).then(() => act(async () => {}));

async function sendNumber(number = "01012345678") {
  const field = within(await dialog()).getByRole("textbox", { name: "Mobile number" });
  await user.type(field, number);
  await user.click(screen.getByRole("button", { name: "Send code" }));
}
const typeCode = async (code: string) =>
  user.type(await screen.findByRole("textbox", { name: /Verification code/ }), code);

beforeEach(() => {
  user = userEvent.setup();
  refreshAvailability.mockReset().mockResolvedValue(rows);
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: media.includes("reduced-motion"),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});
afterEach(() => {
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

describe("a sold-out choice", () => {
  it("has one primary button, Notify me, in the place of Add to bag and Buy now", async () => {
    start();
    show({ locale: "ar" });
    expect(await screen.findByRole("button", { name: "أبلغيني عند التوفر" })).toHaveClass(
      "bg-primary",
    );
    expect(screen.queryByRole("button", { name: "أضيفي إلى الحقيبة" })).toBeNull();
    expect(screen.queryByRole("button", { name: "اشتري الآن" })).toBeNull();
    expect(await screen.findByText("رسالة واحدة على واتساب، بدون حساب.")).toBeVisible();
    expect(
      screen.getAllByRole("button").filter((each) => each.classList.contains("bg-primary")),
    ).toHaveLength(1);
  });

  it("can be chosen, and the button changes with it", async () => {
    start();
    show({ search: "?color=2&size=M" });
    expect(button("Add to bag")).toBeEnabled();
    await user.click(screen.getByRole("radio", { name: "Black, sold out" }));
    // The size stays, although it is sold out in black.
    expect(screen.getByRole("radio", { name: "M, sold out" })).toBeChecked();
    expect(button()).toBeEnabled();
    await user.click(screen.getByRole("radio", { name: "Rose" }));
    expect(button("Add to bag")).toBeEnabled();
    expect(button("Buy now")).toBeEnabled();
  });

  it("asks for the size first when everything is sold out", async () => {
    start({ isCustomer: true });
    show({ search: "?color=1", options: allOf("out") });
    await known();
    await user.click(button());
    expect(screen.getByRole("alert")).toHaveTextContent("Choose a size");
    expect(screen.getByRole("radio", { name: "S, sold out" })).toHaveFocus();
    expect(alertCalls().map(({ call }) => call)).toEqual(["GET /back-in-stock"]);
  });

  it("asks nothing for a product that has everything", async () => {
    start();
    show({ options: allOf("inStock") });
    // The calls of the page wait for one another, so an earlier one would be here by now.
    await user.click(button("Add to bag"));
    expect(await screen.findByText("Added to your bag")).toBeInTheDocument();
    expect(alertCalls()).toEqual([]);
  });
});

describe("a customer", () => {
  it("only taps, reads where the message goes, and can take it back", async () => {
    start({ isCustomer: true });
    show();
    expect(
      await screen.findByText("One message on WhatsApp, to the number of your account."),
    ).toBeVisible();
    await user.click(button());

    expect(await line()).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Notify me" })).toBeNull();
    expect(alertCalls().at(-1)).toEqual({
      call: "POST /back-in-stock",
      body: { variantId: BLACK_M, locale: "En" },
    });

    await user.click(button("Cancel the alert"));
    await waitFor(() => expect(button()).toHaveFocus());
    expect(alertCalls().at(-1)?.call).toBe(`DELETE /back-in-stock/${BLACK_M}`);
    expect(screen.getByText("Alert cancelled")).toBeInTheDocument();
    expect(shop.saved.alerts.size).toBe(0);
  });

  it("sees for each size whether she waits for it", async () => {
    start({ isCustomer: true, alerts: [BLACK_M] });
    show();
    expect(await line()).toBeVisible();
    // It came with the page, so it leaves the keyboard where it is.
    expect(document.body).toHaveFocus();
    await user.click(screen.getByRole("radio", { name: "S, sold out" }));
    expect(button()).toBeEnabled();
    await user.click(screen.getByRole("radio", { name: "M, sold out" }));
    expect(await line()).toBeVisible();
  });

  it("asks once, however often she taps", async () => {
    start({ isCustomer: true });
    show();
    await known();
    const release = shop.hold("POST /back-in-stock");
    await user.click(button());
    await user.click(button());
    release();
    expect(await line()).toBeVisible();
    expect(alertCalls().filter(({ call }) => call.startsWith("POST"))).toHaveLength(1);
  });

  it.each([
    [refusals.alertsFull, "You’re waiting for 20 options, which is the most we allow."],
    [refusals.variantGone, "This product is no longer available"],
    [refusals.down, "We couldn’t save the alert. Check your connection and try again."],
    ["offline", "We couldn’t save the alert. Check your connection and try again."],
  ] as const)("reads below the button why it was not saved: %o", async (refusal, text) => {
    start({ isCustomer: true });
    show();
    await known();
    shop.refuse("POST /back-in-stock", refusal);
    await user.click(button());
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(button()).toBeEnabled();
    expect(button()).toHaveFocus();

    // It is about this size only.
    await user.click(screen.getByRole("radio", { name: "S, sold out" }));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps waiting when it could not be taken back", async () => {
    start({ isCustomer: true, alerts: [BLACK_M] });
    show();
    await line();
    shop.refuse("DELETE /back-in-stock", "offline");
    await user.click(button("Cancel the alert"));
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn’t save the alert.");
    expect(await line()).toBeVisible();
  });
});

describe("a size that is back", () => {
  it("turns into Add to bag while the page is open", async () => {
    start({ isCustomer: true, alerts: [BLACK_M] });
    const read = show();
    await line();
    read(allOf("inStock"));
    expect(button("Add to bag")).toBeEnabled();
    expect(screen.queryByText("We’ll tell you on WhatsApp when it’s back")).toBeNull();
  });

  it("is said when she asks for it, and the page is brought up to date", async () => {
    start({ isCustomer: true });
    const read = show();
    await known();
    shop.refuse("POST /back-in-stock", refusals.backInStock);
    refreshAvailability.mockImplementation(async () => {
      read(allOf("inStock"));
      return allOf("inStock");
    });
    await user.click(button());
    expect(
      await screen.findByText("This option is in stock now. You can add it to your bag."),
    ).toBeVisible();
    await waitFor(() => expect(button("Add to bag")).toHaveFocus());
  });
});

describe("a guest", () => {
  it("confirms her number with a code, and then waits", async () => {
    start();
    show();
    await known();
    await user.click(button());

    const opened = await dialog();
    expect(opened).toHaveTextContent("Linen dress, Black, M");
    expect(opened).toHaveTextContent("We use the number only for this alert.");
    await waitFor(() =>
      expect(within(opened).getByRole("textbox", { name: "Mobile number" })).toHaveFocus(),
    );
    await sendNumber();
    expect(await screen.findByRole("dialog", { name: "Enter the code" })).toBeVisible();
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: /Verification code/ })).toHaveFocus(),
    );
    await typeCode("482913");

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(await line()).toHaveFocus();
    expect(screen.getByText("One message on WhatsApp, to the number you confirmed.")).toBeVisible();
    expect(alertCalls().slice(1)).toEqual([
      { call: "POST /back-in-stock/code", body: { phone: "1012345678", locale: "En" } },
      {
        call: "POST /back-in-stock/confirm",
        body: { variantId: BLACK_M, challengeId: "c", code: "482913", locale: "En" },
      },
    ]);
    expect(sessionStorage).toHaveLength(0);
  });

  it("only taps for the next size", async () => {
    start({ hasProvenPhone: true });
    show();
    expect(
      await screen.findByText("One message on WhatsApp, to the number you confirmed."),
    ).toBeVisible();
    await user.click(button());
    expect(await line()).toHaveFocus();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("gets the dialog when her confirmation has ended meanwhile", async () => {
    start({ hasProvenPhone: true });
    show();
    await known();
    shop.saved.hasProvenPhone = false;
    await user.click(button());
    expect(await dialog()).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("reads at the field that the number is wrong, and above the button why none was sent", async () => {
    start();
    show();
    await known();
    await user.click(button());
    shop.refuse("POST /back-in-stock/code", { status: 400, code: "PHONE_NOT_EGYPTIAN" });
    await sendNumber("0212");
    const field = screen.getByRole("textbox", { name: "Mobile number" });
    await waitFor(() => expect(field).toHaveAccessibleDescription(/valid Egyptian mobile number/));

    shop.refuse("POST /back-in-stock/code", { status: 503, code: "OTP_BUSY" });
    await user.click(screen.getByRole("button", { name: "Send code" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Codes are paused for now.");
  });

  it("can try a wrong code again, change the number, and come back to a code on its way", async () => {
    start();
    show();
    await known();
    await user.click(button());
    await sendNumber();
    await typeCode("111111");
    expect(await screen.findByRole("alert")).toHaveTextContent("You have 4 tries left.");
    expect(shop.saved.alerts.size).toBe(0);

    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await user.click(button());
    expect(await screen.findByRole("dialog", { name: "Enter the code" })).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Change number" }));
    expect(await screen.findByRole("textbox", { name: "Mobile number" })).toHaveValue("1012345678");
  });

  it.each([
    [refusals.backInStock, "This option is in stock now. You can add it to your bag."],
    [refusals.alertsFull, "You’re waiting for 20 options, which is the most we allow."],
  ] as const)(
    "reads on the page why a confirmed number does not wait: %o",
    async (refusal, text) => {
      start();
      show();
      await known();
      await user.click(button());
      await sendNumber();
      shop.refuse("POST /back-in-stock/confirm", refusal);
      await typeCode("482913");
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      expect(await screen.findByText(text, { exact: false })).toBeVisible();
      // The number is confirmed all the same.
      expect(
        screen.getByText("One message on WhatsApp, to the number you confirmed."),
      ).toBeVisible();
      expect(refreshAvailability).toHaveBeenCalledTimes(refusal === refusals.backInStock ? 1 : 0);
    },
  );
});
