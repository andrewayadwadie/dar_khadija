import type { components } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ar from "../../../../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../../../../packages/i18n/src/messages/en.json";
import { fakeShopApi, type Refusal, refusals } from "@/lib/shop/fakeShopApi";
import { ShopProvider, useFavourite } from "@/lib/shop/ShopProvider";
import { ContactForm } from "./ContactForm";
import { fakeTurnstile } from "./fakeTurnstile";

const SEND = "POST /contact";
const NUMBER = "+201012345678";

beforeEach(() => {
  // A browser completes the address of a call by itself, Node does not.
  vi.stubGlobal(
    "Request",
    class extends Request {
      constructor(input: RequestInfo | URL, init?: RequestInit) {
        super(input instanceof Request ? input : new URL(input, window.location.href), init);
      }
    },
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function Heart() {
  const { toggle } = useFavourite(3);
  return <button onClick={() => void toggle()}>Heart</button>;
}

/** Without a site key nothing is checked, so most tests need no script. */
function show(
  locale: "ar" | "en" = "en",
  whatsApp: string | null = NUMBER,
  siteKey: string | null = null,
) {
  render(
    <NextIntlClientProvider messages={{ ar, en }[locale]} locale={locale} timeZone="Africa/Cairo">
      <LocaleProvider locale={locale}>
        <ShopProvider>
          <Heart />
          <ContactForm locale={locale} whatsApp={whatsApp} siteKey={siteKey} />
        </ShopProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
}

const field = (name: string) => screen.getByRole<HTMLInputElement>("textbox", { name });
const topic = () => screen.getByRole<HTMLSelectElement>("combobox", { name: "Topic" });
const press = (name = "Send message") => userEvent.click(screen.getByRole("button", { name }));
const type = (element: HTMLElement, value: string) =>
  fireEvent.change(element, { target: { value } });

const written = {
  name: "Mona Adel",
  phone: "01012345678",
  type: "OrderIssue",
  orderNumber: "DK-261223-4821",
  message: "The dress is one size too small.",
};
function fillIn(other: Partial<typeof written> = {}) {
  const values = { ...written, ...other };
  type(field("Name"), values.name);
  type(field("Phone number"), values.phone);
  if (values.type) type(topic(), values.type);
  type(field("Order number (optional)"), values.orderNumber);
  type(field("Your message"), values.message);
}

type Sent = components["schemas"]["SendContactMessageBody"];
const sent = (api: ReturnType<typeof fakeShopApi>) =>
  api.calls
    .filter(({ method, path }) => `${method} ${path}` === SEND)
    .map(({ body }) => body as Sent);
/** Every address that was asked for, also those that are not about her lists. */
const asked = () => vi.mocked(fetch).mock.calls.map(([value]) => new URL((value as Request).url));

const profile = { fullName: "سارة محمود", phone: "+201098765432" };
const customer = (answer: () => unknown = () => profile) =>
  fakeShopApi({
    isCustomer: true,
    other: (request) => (new URL(request.url).pathname === "/api/v1/me" ? answer() : undefined),
  });

it("sends what she wrote in the language of the page, then confirms it and takes the focus", async () => {
  const api = fakeShopApi();
  show();
  fillIn({ name: "  Mona Adel ", message: "\n The dress is one\tsize\ntoo small. \n" });
  await press();
  const thanks = await screen.findByText("We received your message");
  expect(sent(api)).toEqual([
    {
      ...written,
      message: "The dress is one size\ntoo small.",
      token: null,
      subject: "",
      sendKey: expect.stringMatching(/^[0-9a-f-]{36}$/) as string,
    },
  ]);
  expect(asked().find(({ pathname }) => pathname.endsWith("/contact"))?.search).toBe("?lang=en");
  expect(document.activeElement).toContainElement(thanks);
  expect(screen.getByText(/We’ll reply soon, on WhatsApp or by calling/)).toBeVisible();
  expect(screen.queryByRole("textbox")).toBeNull();
});

it("leaves the order number out when there is none", async () => {
  const api = fakeShopApi();
  show();
  fillIn({ orderNumber: "  " });
  await press();
  await screen.findByText("We received your message");
  expect(sent(api)[0]?.orderNumber).toBeNull();
});

it("says at each field what is missing and leads her to the first", async () => {
  const api = fakeShopApi();
  show();
  await press();
  expect(field("Name")).toHaveAccessibleDescription("Enter your name.");
  expect(field("Name")).toHaveFocus();
  expect(field("Phone number")).toHaveAccessibleDescription(/^Check the number: an Egyptian/);
  expect(topic()).toHaveAccessibleDescription("Choose a topic.");
  expect(field("Order number (optional)")).not.toHaveAttribute("aria-invalid");
  expect(field("Your message")).toHaveAccessibleDescription("Write at least 10 characters.");
  expect(screen.queryByRole("alert")).toBeNull();
  expect(sent(api)).toEqual([]);

  // What she has mended is not wrong any more; the rest still is.
  type(field("Name"), "Mona");
  expect(field("Name")).not.toHaveAttribute("aria-invalid");
  expect(topic()).toHaveAttribute("aria-invalid", "true");
  await press();
  expect(field("Phone number")).toHaveFocus();
});

it.each<[string, Partial<typeof written>, string, string]>([
  ["the name", { name: "a".repeat(101) }, "Name", "Your name is longer than 100 characters."],
  ["the topic", { type: "" }, "Topic", "Choose a topic."],
  [
    "the order number",
    { orderNumber: "1".repeat(31) },
    "Order number (optional)",
    "The order number is longer than 30 characters.",
  ],
  ["a short text", { message: "  too few  " }, "Your message", "Write at least 10 characters."],
  [
    "a long text",
    { message: "a".repeat(2001) },
    "Your message",
    "Your message is longer than 2,000 characters.",
  ],
])("refuses %s before anything is sent, and keeps it", async (_, wrong, name, reason) => {
  const api = fakeShopApi();
  show();
  fillIn(wrong);
  await press();
  const control = name === "Topic" ? topic() : field(name);
  expect(control).toHaveAccessibleDescription(expect.stringContaining(reason) as string);
  expect(control).toHaveFocus();
  expect(field("Your message")).toHaveValue(wrong.message ?? written.message);
  expect(sent(api)).toEqual([]);
});

it("takes the longest name, order number and text", async () => {
  const api = fakeShopApi();
  show();
  fillIn({ name: "a".repeat(100), orderNumber: "1".repeat(30), message: "a".repeat(2000) });
  await press();
  await screen.findByText("We received your message");
  expect(sent(api)).toHaveLength(1);
});

it("shows a phone the server does not take at its field", async () => {
  const api = fakeShopApi();
  api.refuse(SEND, { status: 400, code: "PHONE_INVALID" });
  show();
  fillIn({ phone: "0233456789" });
  await press();
  await waitFor(() =>
    expect(field("Phone number")).toHaveAccessibleDescription(/with its country code\.$/),
  );
  expect(field("Phone number")).toHaveFocus();
  expect(field("Phone number")).toHaveValue("0233456789");
  expect(field("Your message")).toHaveValue(written.message);
});

it.each([
  ["name", "Name"],
  ["message", "Your message"],
  ["orderNumber", "Order number (optional)"],
])("shows what else the server refuses at its field: %s", async (key, name) => {
  const api = fakeShopApi();
  const errors = { [key]: ["Not taken."] };
  api.refuse(SEND, { status: 400, code: "VALIDATION_FAILED", errors });
  show();
  fillIn();
  await press();
  await waitFor(() => expect(field(name)).toHaveAttribute("aria-invalid", "true"));
  expect(field(name)).toHaveFocus();
  expect(screen.queryByRole("alert")).toBeNull();
});

const wait = (retryAfterSeconds: number) => ({ ...refusals.tooMany, retryAfterSeconds });
it.each<[string, Refusal, string]>([
  ["a minute", wait(30), "Try again in 1 minute."],
  ["minutes", wait(1501), "Try again in 26 minutes."],
  ["an hour, in minutes too", wait(3600), "Try again in 60 minutes."],
  ["no connection", "offline", "We couldn’t send your message."],
  ["a server that is down", refusals.down, "We couldn’t send your message."],
  ["a refusal without a field", { status: 400, code: "VALIDATION_FAILED" }, "We couldn’t send"],
])("explains the rest above the button and offers WhatsApp: %s", async (_, refusal, text) => {
  const api = fakeShopApi();
  api.refuse(SEND, refusal);
  show();
  fillIn();
  await press();
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent(text);
  expect(alert).toHaveTextContent("Or message us on WhatsApp now.");
  const chat = within(alert).getByRole("link", { name: "Chat with us on WhatsApp" });
  const address = new URL(chat.getAttribute("href") ?? "");
  expect(address.pathname).toBe("/201012345678");
  expect(address.searchParams.get("text")).toBe("Hello Dar Khadija, I have a question.");
  // This page stays open with her text.
  expect(chat).toHaveAttribute("target", "_blank");
  expect(field("Name")).toHaveValue(written.name);
  expect(field("Phone number")).toHaveValue(written.phone);
  expect(topic()).toHaveValue(written.type);
  expect(field("Order number (optional)")).toHaveValue(written.orderNumber);
  expect(field("Your message")).toHaveValue(written.message);

  await press();
  expect(await screen.findByText("We received your message")).toBeVisible();
});

it("does not offer WhatsApp when the shop has no number", async () => {
  const api = fakeShopApi();
  api.refuse(SEND, "offline");
  show("en", null);
  fillIn();
  await press();
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Check your connection and try again.");
  expect(alert).not.toHaveTextContent("WhatsApp");
  expect(within(alert).queryByRole("link")).toBeNull();
});

it.each([
  [60, "بعد دقيقة واحدة."],
  [120, "بعد دقيقتين."],
  [240, "بعد ٤ دقائق."],
  [3600, "بعد ٦٠ دقيقة."],
])("says the waiting time in Arabic: %i seconds", async (seconds, text) => {
  const api = fakeShopApi();
  api.refuse(SEND, wait(seconds));
  show("ar");
  type(field("الاسم"), "منى");
  type(field("رقم الهاتف"), "٠١٠١٢٣٤٥٦٧٨");
  type(screen.getByRole("combobox", { name: "موضوع الرسالة" }), "Complaint");
  type(field("رسالتكِ"), "وصل الفستان بمقاس آخر");
  await press("إرسال الرسالة");
  expect(await screen.findByRole("alert")).toHaveTextContent(text);
});

it("counts the characters, aloud only near the end", () => {
  fakeShopApi();
  show();
  expect(screen.getByText("0 of 2,000 characters")).toHaveAttribute("aria-live", "off");
  type(field("Your message"), "a".repeat(1900));
  expect(screen.getByText("1,900 of 2,000 characters")).toHaveAttribute("aria-live", "polite");
});

it("fills in the name and phone of a customer", async () => {
  const api = customer();
  show();
  await waitFor(() => expect(field("Name")).toHaveValue("سارة محمود"));
  expect(field("Phone number")).toHaveValue("+201098765432");
  type(topic(), "Inquiry");
  type(field("Your message"), "When is the black dress back?");
  await press();
  await screen.findByText("We received your message");
  expect(sent(api)[0]).toMatchObject({ name: "سارة محمود", phone: "+201098765432" });
});

it("never writes over what she typed, or emptied, before her details came", async () => {
  let answer: (details: typeof profile) => void = () => undefined;
  customer(() => new Promise((resolve) => (answer = resolve)));
  show();
  await waitFor(() => expect(asked().map(({ pathname }) => pathname)).toContain("/api/v1/me"));
  type(field("Name"), "Mona");
  type(field("Name"), "");
  answer(profile);
  await waitFor(() => expect(field("Phone number")).toHaveValue("+201098765432"));
  expect(field("Name")).toHaveValue("");
});

it("does not ask for the details of a guest", async () => {
  fakeShopApi();
  show();
  fillIn();
  await press();
  await screen.findByText("We received your message");
  expect(asked().map(({ pathname }) => pathname)).not.toContain("/api/v1/me");
});

it("keeps the key of a text whose answer was lost, and makes a new one for another text", async () => {
  const api = fakeShopApi();
  for (let i = 0; i < 3; i++) api.refuse(SEND, "offline");
  show();
  fillIn();
  const failsAgain = async (times: number) => {
    await press();
    await waitFor(() => expect(sent(api)).toHaveLength(times));
    await screen.findByRole("alert");
  };
  await failsAgain(1);
  await failsAgain(2);
  type(field("Your message"), `${written.message} Please help.`);
  await failsAgain(3);
  type(topic(), "Complaint");
  await press();
  await screen.findByText("We received your message");

  const [first, repeated, longer, retitled] = sent(api).map(({ sendKey }) => sendKey);
  expect(repeated).toBe(first);
  expect(new Set([first, longer, retitled]).size).toBe(3);
});

it("sends one message for two quick presses, and says that it is on its way", async () => {
  const api = fakeShopApi();
  const release = api.hold(SEND);
  show();
  fillIn();
  await press();
  expect(screen.getByRole("button", { name: "Send message" })).toHaveAttribute("aria-busy", "true");
  expect(screen.getByText("Sending your message")).toHaveAttribute("role", "status");
  fireEvent.submit(field("Name").closest("form") as HTMLFormElement);
  release();
  await screen.findByText("We received your message");
  expect(sent(api)).toHaveLength(1);
});

it("waits for the heart she pressed before, so one visitor stays one guest", async () => {
  const api = fakeShopApi();
  const release = api.hold("PUT /favorites/3");
  show();
  await press("Heart");
  fillIn();
  await press();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(sent(api)).toEqual([]);
  release();
  expect(await screen.findByText("We received your message")).toBeVisible();
});

it("sends also while her browser blocks cookies", async () => {
  const api = fakeShopApi();
  vi.spyOn(navigator, "cookieEnabled", "get").mockReturnValue(false);
  show();
  fillIn();
  await press();
  expect(await screen.findByText("We received your message")).toBeVisible();
  expect(sent(api)).toHaveLength(1);
});

it("starts another message empty except for her name and phone", async () => {
  const api = fakeShopApi();
  show();
  fillIn();
  await press();
  await screen.findByText("We received your message");
  await press("Send another message");
  expect(field("Name")).toHaveValue(written.name);
  expect(field("Phone number")).toHaveValue(written.phone);
  expect(topic()).toHaveValue("");
  expect(topic()).toHaveFocus();
  expect(field("Order number (optional)")).toHaveValue("");
  expect(field("Your message")).toHaveValue("");

  // The same words once more are a message of their own.
  fillIn();
  await press();
  await screen.findByText("We received your message");
  const [first, second] = sent(api);
  expect(second?.sendKey).not.toBe(first?.sendKey);
});

it("never puts what she typed into the address, also before the page is ready", () => {
  fakeShopApi();
  show();
  expect(field("Name").closest("form")).toHaveAttribute("method", "post");
});

it("reads phones and order numbers from left to right, and her text its own way", () => {
  fakeShopApi();
  show("ar");
  expect(field("رقم الهاتف")).toHaveAttribute("dir", "ltr");
  expect(field("رقم الطلب (اختياري)")).toHaveAttribute("dir", "ltr");
  // An empty field with "auto" would start at the left.
  expect(field("رسالتكِ")).not.toHaveAttribute("dir");
  type(field("رسالتكِ"), "Hello, I have a question");
  expect(field("رسالتكِ")).toHaveAttribute("dir", "auto");
});

/** The form while Turnstile checks who fills it in. She is in its first field, and its script has come. */
async function showChecked() {
  const api = fakeShopApi();
  const cloudflare = fakeTurnstile();
  show("en", NUMBER, "site-key");
  expect(cloudflare.scripts()).toHaveLength(0);
  await userEvent.click(field("Name"));
  await cloudflare.load();
  fillIn();
  return { api, cloudflare };
}

it("sends the token of the check, and takes the check away with the form", async () => {
  const { api, cloudflare } = await showChecked();
  await cloudflare.tell("callback", "token-1");
  await press();
  await screen.findByText("We received your message");
  expect(sent(api).map(({ token }) => token)).toEqual(["token-1"]);
  expect(cloudflare.remove).toHaveBeenCalledOnce();

  // The focus comes into the next form by itself, and that is enough.
  await press("Send another message");
  await waitFor(() => expect(cloudflare.render).toHaveBeenCalledTimes(2));
  fillIn();
  await cloudflare.tell("callback", "token-2");
  await press();
  await screen.findByText("We received your message");
  expect(sent(api).map(({ token }) => token)).toEqual(["token-1", "token-2"]);
});

it("asks her to tick the box, and sends once she has", async () => {
  const { api, cloudflare } = await showChecked();
  // The box may show before she is done. It speaks for itself.
  await cloudflare.tell("before-interactive-callback");
  expect(screen.queryByText(/^Tick the box/)).toBeNull();
  await press();
  const request = await screen.findByText("Tick the box under the button to finish sending.");
  expect(request).toHaveAttribute("role", "status");
  expect(request).not.toHaveClass("sr-only");
  expect(sent(api)).toEqual([]);

  await cloudflare.tell("callback", "token-1");
  await screen.findByText("We received your message");
  expect(sent(api)[0]?.token).toBe("token-1");
});

it("says that nothing was sent when she does not tick it, and keeps her text", async () => {
  const { api, cloudflare } = await showChecked();
  await cloudflare.tell("before-interactive-callback");
  await press();
  await cloudflare.tell("timeout-callback");
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("Your message has not been sent yet.");
  expect(alert).toHaveTextContent("Or message us on WhatsApp now.");
  expect(screen.queryByText(/^Tick the box/)).toBeNull();
  expect(field("Your message")).toHaveValue(written.message);
  expect(sent(api)).toEqual([]);

  await press();
  await cloudflare.tell("before-interactive-callback");
  await cloudflare.tell("callback", "token-2");
  await screen.findByText("We received your message");
  expect(sent(api)[0]?.token).toBe("token-2");
});

it.each<[string, Refusal, string]>([
  [
    "a failed check",
    { status: 400, code: "CAPTCHA_FAILED" },
    "The check did not go through, so your message was not sent. Try again.",
  ],
  ["no connection", "offline", "We couldn’t send your message."],
])("keeps her text and gets a fresh token after %s", async (_, refusal, text) => {
  const { api, cloudflare } = await showChecked();
  api.refuse(SEND, refusal);
  await cloudflare.tell("callback", "token-1");
  await press();
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent(text);
  expect(within(alert).getByRole("link", { name: "Chat with us on WhatsApp" })).toBeVisible();
  expect(field("Your message")).toHaveValue(written.message);
  expect(cloudflare.reset).toHaveBeenCalledOnce();

  await press();
  await cloudflare.tell("callback", "token-2");
  await screen.findByText("We received your message");
  const [first, second] = sent(api);
  expect([first?.token, second?.token]).toEqual(["token-1", "token-2"]);
  expect(second?.sendKey).toBe(first?.sendKey);
});

it("sends without a token when her browser blocks the check", async () => {
  const api = fakeShopApi();
  const cloudflare = fakeTurnstile();
  show("en", NUMBER, "site-key");
  await userEvent.click(field("Name"));
  await cloudflare.block();
  fillIn();
  await press();
  await cloudflare.block();
  await screen.findByText("We received your message");
  expect(sent(api).map(({ token }) => token)).toEqual([null]);
});

it("has a field that only a program finds and fills in", async () => {
  const api = fakeShopApi();
  show();
  const hidden = document.querySelector<HTMLInputElement>('input[name="subject"]');
  if (!hidden) throw new Error("There must be a hidden field.");
  expect(hidden).toHaveAttribute("tabindex", "-1");
  expect(hidden).toHaveAttribute("autocomplete", "off");
  expect(hidden).not.toHaveAttribute("type", "hidden");
  expect(hidden.closest("[aria-hidden=true]")).toHaveClass("sr-only");
  expect(screen.getAllByRole("textbox")).toHaveLength(4);

  fillIn();
  hidden.value = "Cheap watches";
  await press();
  await screen.findByText("We received your message");
  expect(sent(api)[0]?.subject).toBe("Cheap watches");
});
