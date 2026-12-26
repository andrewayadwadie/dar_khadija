import { LocaleProvider } from "@dar-khadija/ui";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ar from "../../../../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../../../../packages/i18n/src/messages/en.json";
import { ContactDetails, type ContactSettings, hasContactDetails } from "./ContactDetails";

beforeEach(() => {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => vi.unstubAllGlobals());

const full: ContactSettings = {
  whatsApp: "+201012345678",
  phones: [
    { label: "خدمة العملاء", number: "+201012345678", isWhatsApp: true },
    { label: "المحل", number: "+20233456789", isWhatsApp: false },
  ],
  address: "١٢ شارع التحرير، الدقي",
  mapUrl: "https://maps.example.com/store",
  workingHours: "يومياً من ١٠ ص إلى ١٠ م",
  socialLinks: [{ platform: "Instagram", url: "https://instagram.com/dk" }],
};

function show(other: Partial<ContactSettings> = {}, locale: "ar" | "en" = "ar") {
  render(
    <NextIntlClientProvider messages={{ ar, en }[locale]} locale={locale}>
      <LocaleProvider locale={locale}>
        <ContactDetails settings={{ ...full, ...other }} />
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
}

const parts = ["الهاتف", "العنوان", "مواعيد العمل", "تابعينا"];
const headings = () => screen.queryAllByRole("heading").map(({ textContent }) => textContent);
const chats = () => screen.queryAllByRole("link", { name: "تحدّثي معنا على واتساب" });
const maps = () => screen.queryAllByRole("link", { name: "افتحي الخريطة" });

it("shows every way to reach the shop", () => {
  show();
  const [chat] = chats();
  const address = new URL(chat?.getAttribute("href") ?? "");
  expect(address.pathname).toBe("/201012345678");
  expect(address.searchParams.get("text")).toBe("مرحباً دار خديجة، لديّ استفسار.");
  expect(chat).toHaveAttribute("target", "_blank");

  expect(headings()).toEqual(parts);
  // The WhatsApp button does not show its number, so that one is listed too.
  for (const [name, href] of [
    ["+20 10 1234 5678", "tel:+201012345678"],
    ["+20 2 3345 6789", "tel:+20233456789"],
  ] as const) {
    const call = screen.getByRole("link", { name });
    expect(call).toHaveAttribute("href", href);
    expect(call).toHaveAttribute("dir", "ltr");
  }
  expect(screen.getByText(/خدمة العملاء/)).toBeVisible();
  expect(screen.getByText("١٢ شارع التحرير، الدقي")).toBeVisible();
  expect(maps()[0]).toHaveAttribute("href", "https://maps.example.com/store");
  expect(maps()[0]).toHaveAttribute("target", "_blank");
  expect(screen.getByText("يومياً من ١٠ ص إلى ١٠ م")).toBeVisible();
  expect(screen.getByRole("link", { name: "إنستجرام" })).toBeVisible();
});

it("greets in English on the English page", () => {
  show({}, "en");
  const chat = screen.getByRole("link", { name: "Chat with us on WhatsApp" });
  expect(new URL(chat.getAttribute("href") ?? "").searchParams.get("text")).toBe(
    "Hello Dar Khadija, I have a question.",
  );
  expect(headings()).toEqual(["Phone", "Address", "Working hours", "Follow us"]);
});

it.each<[string, Partial<ContactSettings>, string]>([
  ["phones", { phones: [] }, "الهاتف"],
  ["address and map", { address: null, mapUrl: null }, "العنوان"],
  ["hours", { workingHours: null }, "مواعيد العمل"],
  ["social links", { socialLinks: [] }, "تابعينا"],
])("leaves the heading out with what is missing: %s", (_, missing, heading) => {
  show(missing);
  expect(headings()).toEqual(parts.filter((name) => name !== heading));
  expect(chats()).toHaveLength(1);
});

it("has no WhatsApp button without a number", () => {
  show({ whatsApp: null });
  expect(chats()).toHaveLength(0);
  expect(headings()).toEqual(parts);
});

it.each<[string, Partial<ContactSettings>, number]>([
  ["an address without a map", { mapUrl: null }, 0],
  ["a map without an address", { address: null }, 1],
])("keeps the part of %s", (_, missing, count) => {
  show(missing);
  expect(headings()).toEqual(parts);
  expect(maps()).toHaveLength(count);
});

it("knows when there is nothing to show at all", () => {
  const nothing: ContactSettings = {
    whatsApp: null,
    phones: [],
    address: null,
    mapUrl: null,
    workingHours: null,
    socialLinks: [],
  };
  expect(hasContactDetails(nothing)).toBe(false);
  for (const key of Object.keys(nothing) as (keyof ContactSettings)[])
    expect(hasContactDetails({ ...nothing, [key]: full[key] })).toBe(true);
});
