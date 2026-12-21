import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, expect, it, vi } from "vitest";
import ar from "../../../../../../../../packages/i18n/src/messages/ar.json";
import { ShareButton } from "./ShareButton";

const name = "فستان سهرة";
const path = "/ar/p/evening-dress";
const url = "https://shop.test/ar/p/evening-dress";

function show() {
  render(
    <NextIntlClientProvider locale="ar" messages={ar} timeZone="Africa/Cairo">
      <ShareButton name={name} canonicalUrl={url} locale="ar" />
    </NextIntlClientProvider>,
  );
  return screen.getByRole("button", { name: "شاركي المنتج" });
}

afterEach(() => vi.unstubAllGlobals());

it("uses the native share sheet with the canonical product URL when available", async () => {
  const share = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { share });
  await userEvent.click(show());

  expect(share).toHaveBeenCalledWith({ title: name, url });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("shares the name and URL on WhatsApp and announces a successful copy in Arabic", async () => {
  const user = userEvent.setup();
  const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
  await user.click(show());

  const whatsapp = new URL(
    screen.getByRole("link", { name: "شاركي عبر واتساب" }).getAttribute("href") ?? "",
  );
  expect(whatsapp.origin).toBe("https://wa.me");
  expect(whatsapp.searchParams.get("text")).toBe(`${name} ${url}`);
  expect(screen.getByText(url)).toHaveAttribute("dir", "ltr");

  await user.click(screen.getByRole("button", { name: "انسخي الرابط" }));
  expect(writeText).toHaveBeenCalledWith(url);
  expect(screen.getByRole("status")).toHaveTextContent("تم نسخ الرابط");
});

it("uses the current origin for a relative canonical path instead of the selection URL", async () => {
  const share = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal("navigator", { share });
  render(
    <NextIntlClientProvider locale="ar" messages={ar} timeZone="Africa/Cairo">
      <ShareButton name={name} canonicalUrl={path} locale="ar" />
    </NextIntlClientProvider>,
  );
  await userEvent.click(screen.getByRole("button", { name: "شاركي المنتج" }));

  expect(share).toHaveBeenCalledWith({
    title: name,
    url: new URL(path, window.location.origin).href,
  });
});
