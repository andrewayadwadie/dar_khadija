import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import texts from "../../../../../../../packages/i18n/src/messages/ar.json";
import { showOrders as showWithApi } from "../../orders/test-providers";
import type { Message } from "../messages";
import { aMessage, COLLEAGUE, fakeApi, ME } from "../testing";
import { MessageView } from "./MessageView";

const { message: t, statuses } = texts.dashboard.messages;
const { errors } = texts.dashboard;

// jsdom cannot open a link. The press itself is what counts here.
document.addEventListener("click", (event) => {
  if (event.target instanceof Element && event.target.closest("a")) event.preventDefault();
});

async function open(more: Partial<Message> = {}) {
  const api = fakeApi({ messages: [aMessage(1, more)] });
  showWithApi(<MessageView id={1} />, api.answer);
  await screen.findByRole("heading", { level: 1, name: "رسالة من سارة 1" });
  // Who she is decides whether a message is hers or a colleague's.
  await waitFor(() => expect(api.calls("/auth/me")).toHaveLength(1));
  return api;
}

const reply = () => screen.getByRole("link", { name: t.reply });
const status = () => screen.getByRole("combobox", { name: t.status });
const note = () => screen.getByRole("textbox", { name: t.note });
const setStatus = (value: Message["status"]) => fireEvent.change(status(), { target: { value } });

it("marks the message as read once when it opens, and nothing else", async () => {
  const api = await open();
  expect(api.calls("/read")).toHaveLength(1);
  expect(api.sent.filter(({ path }) => path.startsWith("/messages/1"))).toHaveLength(1);
  expect(status()).toHaveValue("New");
});

it("shows her text as text, whatever is in it", async () => {
  await open({ message: "<b>أريد</b> تبديله\nhttps://example.com/p/dress" });
  const text = screen.getByText(/تبديله/);
  expect(text).toHaveTextContent("<b>أريد</b> تبديله https://example.com/p/dress");
  expect(text).toHaveAttribute("dir", "auto");
  expect(text.className).toContain("whitespace-pre-line");
  expect(text.querySelector("b, a")).toBeNull();
});

it.each([
  ["Ar", "مرحباً، معكِ دار خديجة بخصوص رسالتكِ إلينا."],
  ["En", "Hello, this is Dar Khadija about the message you sent us."],
] as const)("answers in her language (%s), and the message is hers", async (locale, greeting) => {
  const api = await open({ locale });
  expect(screen.getByText(t.notHandled)).toBeVisible();
  const link = reply();
  const address = new URL(link.getAttribute("href") ?? "");
  expect(address.origin + address.pathname).toBe("https://wa.me/201000000001");
  expect(address.searchParams.get("text")).toBe(greeting);
  expect(link).toHaveAttribute("target", "_blank");
  expect(link.className).toContain("bg-primary");
  expect(screen.getByRole("link", { name: t.call })).toHaveAttribute("href", "tel:+201000000001");

  fireEvent.click(link);
  expect(await screen.findByText(t.taken)).toBeVisible();
  expect(status()).toHaveValue("InProgress");
  expect(screen.getByText(ME).closest("p")).toHaveTextContent("المسؤول: منى حسن، ٢٦ ديسمبر");
  expect(api.calls("/take")).toHaveLength(1);

  // It is hers already, so a second look at WhatsApp changes nothing.
  fireEvent.click(reply());
  await waitFor(() => expect(status()).toHaveValue("InProgress"));
  expect(api.calls("/take")).toHaveLength(1);
});

it("names the colleague who has it before the reply, and does not take it from them", async () => {
  const api = await open({
    status: "InProgress",
    handledBy: COLLEAGUE,
    handledAt: "2026-12-26T09:00:00Z",
  });
  const warning = await screen.findByText(/اتفقا على الرد أولاً/);
  expect(within(warning).getByText(COLLEAGUE).tagName).toBe("BDI");
  expect(warning.compareDocumentPosition(reply()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.queryByText(t.taken)).toBeNull();
  fireEvent.click(reply());
  expect(api.calls("/take")).toHaveLength(0);
});

it("reads again after a race, and says who was quicker", async () => {
  const api = await open();
  api.refuse("/messages/1/take", 409, "CONCURRENCY_CONFLICT", () =>
    api.meanwhile(1, api.taken(COLLEAGUE)),
  );
  fireEvent.click(reply());
  expect(await screen.findByText(/اتفقا على الرد أولاً/)).toHaveTextContent(COLLEAGUE);
  expect(status()).toHaveValue("InProgress");
  expect(api.calls("/take")).toHaveLength(1);
  expect(screen.queryByText(t.stale)).toBeNull();
});

it("takes it once more when a colleague only opened it at that moment", async () => {
  const api = await open();
  api.refuse("/messages/1/take", 409, "CONCURRENCY_CONFLICT");
  fireEvent.click(reply());
  expect(await screen.findByText(t.taken)).toBeVisible();
  expect(api.calls("/take")).toHaveLength(2);
});

it("says when WhatsApp opened but the message is not hers", async () => {
  const api = await open();
  api.refuse("/messages/1/take", 500, "UNEXPECTED_ERROR");
  fireEvent.click(reply());
  expect(await screen.findByText(t.notTaken)).toBeVisible();
  expect(status()).toHaveValue("New");
});

it("sets the status with the version she has read", async () => {
  const api = await open();
  setStatus("Replied");
  expect(await screen.findByText(t.statusChanged)).toBeVisible();
  expect(api.calls("/status").map(({ body }) => body)).toEqual([
    { status: "Replied", version: "N1" },
  ]);
  expect(status()).toHaveValue("Replied");
  expect(screen.getByText(ME)).toBeVisible();
});

it("offers nothing for spam but the way back", async () => {
  const api = await open({ status: "Spam", handledBy: ME, handledAt: "2026-12-26T09:00:00Z" });
  expect(screen.queryByRole("link", { name: t.reply })).toBeNull();
  expect(screen.queryByRole("link", { name: t.call })).toBeNull();
  expect(screen.queryByRole("combobox")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: t.notSpam }));
  expect(await screen.findByText(t.newAgain)).toBeVisible();
  expect(api.calls("/status").at(-1)?.body).toMatchObject({ status: "New" });
  expect(reply()).toBeVisible();
  expect(status()).toHaveValue("New");
});

it("says what becomes of a message marked as spam, and keeps the keyboard on the page", async () => {
  await open();
  status().focus();
  setStatus("Spam");
  expect(await screen.findByText(t.movedToSpam)).toBeVisible();
  expect(screen.getByRole("button", { name: t.notSpam })).toBeVisible();
  expect(screen.queryByRole("link", { name: t.reply })).toBeNull();
  await waitFor(() => expect(document.body).not.toHaveFocus());
});

it("overwrites nothing after a conflict, keeps her note, and shows the one saved meanwhile", async () => {
  const api = await open();
  fireEvent.change(note(), { target: { value: "أرسلت لها المقاسات" } });
  api.meanwhile(1, { ...api.taken(COLLEAGUE), internalNote: "طلبت صورة" });
  fireEvent.click(screen.getByRole("button", { name: t.saveNote }));
  expect(await screen.findByText(t.stale)).toBeVisible();
  expect(status()).toBeDisabled();
  expect(screen.getByRole("button", { name: t.saveNote })).toBeDisabled();
  expect(note()).toHaveValue("أرسلت لها المقاسات");

  fireEvent.click(screen.getByRole("button", { name: t.reload }));
  expect(await screen.findByText(/اتفقا على الرد أولاً/)).toHaveTextContent(COLLEAGUE);
  expect(screen.queryByText(t.stale)).toBeNull();
  expect(note()).toHaveValue("أرسلت لها المقاسات");
  // She sees what she would replace.
  expect(screen.getByText("طلبت صورة")).toBeVisible();
  await waitFor(() => expect(document.body).not.toHaveFocus());

  fireEvent.click(screen.getByRole("button", { name: t.saveNote }));
  expect(await screen.findByText(t.noteSaved)).toBeVisible();
  expect(api.calls("/note").at(-1)?.body).toEqual({ note: "أرسلت لها المقاسات", version: "N2" });
  expect(screen.queryByText("طلبت صورة")).toBeNull();
});

it("empties the note when nothing is left of it", async () => {
  const api = await open({ internalNote: "قديمة" });
  expect(note()).toHaveAttribute("maxlength", "500");
  fireEvent.change(note(), { target: { value: "  " } });
  fireEvent.click(screen.getByRole("button", { name: t.saveNote }));
  expect(await screen.findByText(t.noteSaved)).toBeVisible();
  expect(api.calls("/note").at(-1)?.body).toMatchObject({ note: null });
});

it("saves a note right after a change of status, with the newer version", async () => {
  const api = await open();
  fireEvent.change(note(), { target: { value: "تم" } });
  setStatus("Closed");
  fireEvent.click(screen.getByRole("button", { name: t.saveNote }));
  expect(await screen.findByText(t.noteSaved)).toBeVisible();
  expect(api.calls("/note").map(({ body }) => body)).toEqual([{ note: "تم", version: "N2" }]);
  expect(status()).toHaveValue("Closed");
});

it("links the order, and warns when it is of somebody else", async () => {
  await open({
    orderNumber: "DK-261223-4821",
    order: { id: 7, number: "DK-261223-4821", isOfAnotherPhone: true },
  });
  const link = screen.getByRole("link", { name: "DK-261223-4821" });
  expect(link).toHaveAttribute("href", "/ar/orders/7");
  expect(within(link).getByText("DK-261223-4821")).toHaveAttribute("dir", "ltr");
  expect(screen.getByText(t.otherPhone)).toBeVisible();
});

it("does not warn when the order is hers", async () => {
  await open({
    orderNumber: "DK-261223-4821",
    order: { id: 7, number: "DK-261223-4821", isOfAnotherPhone: false },
  });
  expect(screen.queryByText(t.otherPhone)).toBeNull();
  expect(screen.queryByText(t.orderNotFound)).toBeNull();
});

it("shows a number that no order has as she typed it, and no order when she named none", async () => {
  await open({ orderNumber: "طلب الأسبوع الماضي" });
  expect(screen.getByText("طلب الأسبوع الماضي")).toBeVisible();
  expect(screen.getByText(t.orderNotFound)).toBeVisible();
  expect(screen.queryByRole("link", { name: "طلب الأسبوع الماضي" })).toBeNull();
});

it("leaves the order out when she named none", async () => {
  await open();
  expect(screen.queryByRole("heading", { name: t.order })).toBeNull();
});

it.each([
  [{ state: "Waiting", sentAt: null }, t.email.Waiting],
  [{ state: "Sent", sentAt: "2026-12-26T08:01:00Z" }, "أُرسلت بالبريد في ٢٦ ديسمبر ١٠:٠١ ص"],
  [{ state: "Failed", sentAt: null }, t.email.Failed],
  [{ state: "NoAddress", sentAt: null }, t.email.NoAddress],
] as const)("says how its email went: %o", async (email, text) => {
  await open({ email });
  expect(screen.getByText(text)).toBeVisible();
});

it("warns that nobody checked whether a person wrote it, and only then", async () => {
  await open({ isChecked: false });
  expect(screen.getByText(texts.dashboard.messages.notChecked)).toBeVisible();
  expect(screen.getByText(t.notChecked)).toBeVisible();
  cleanup();
  await open();
  expect(screen.queryByText(texts.dashboard.messages.notChecked)).toBeNull();
  expect(screen.queryByText(t.notChecked)).toBeNull();
});

it("says that a message is gone, when it opens and after", async () => {
  const api = fakeApi({ messages: [] });
  showWithApi(<MessageView id={9} />, api.answer);
  expect(await screen.findByText(errors.MESSAGE_NOT_FOUND)).toBeVisible();
  expect(screen.queryByRole("combobox")).toBeNull();
});

it("says that it is gone when she changes it", async () => {
  const api = await open();
  api.remove(1);
  setStatus("Closed");
  expect(await screen.findByText(errors.MESSAGE_NOT_FOUND)).toBeVisible();
  expect(status()).toBeDisabled();
  expect(statuses.New).toBe("جديدة");
});
