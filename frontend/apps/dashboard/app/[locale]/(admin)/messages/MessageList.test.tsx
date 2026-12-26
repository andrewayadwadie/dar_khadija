import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import texts from "../../../../../../packages/i18n/src/messages/ar.json";
import { showOrders as showWithApi } from "../orders/test-providers";
import { MessageList } from "./MessageList";
import { aMessage, COLLEAGUE, fakeApi } from "./testing";

const address = vi.hoisted(() => ({ query: "", push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/messages",
  useSearchParams: () => new URLSearchParams(address.query),
  useRouter: () => ({ push: address.push, replace: address.replace }),
}));

const t = texts.dashboard.messages;

beforeEach(() => {
  address.query = "";
  address.push.mockClear();
  address.replace.mockClear();
});

function open(options: Parameters<typeof fakeApi>[0], query = "") {
  address.query = query;
  const api = fakeApi(options);
  showWithApi(<MessageList />, api.answer);
  return api;
}

const rowOf = async (name: string) => {
  const row = (await screen.findByRole("link", { name })).closest("tr");
  if (!row) throw new Error("The link must be in the table");
  return within(row);
};

it("shows who wrote what, who has it, and says in words that it is unread", async () => {
  open({
    messages: [
      aMessage(1),
      aMessage(2, {
        isRead: true,
        status: "InProgress",
        handledBy: COLLEAGUE,
        type: "OrderIssue",
        email: { state: "Failed", sentAt: null },
        isChecked: false,
      }),
    ],
  });
  const first = await rowOf("رسالة من سارة 1، شكوى");
  expect(first.getByRole("link")).toHaveAttribute("href", "/ar/messages/1");
  expect(first.getByText(t.unread)).toBeInTheDocument();
  expect(first.getByText("وصل الفستان بمقاس آخر 1")).toHaveAttribute("dir", "auto");
  expect(first.getByText(t.statuses.New)).toBeVisible();
  expect(first.queryByText(t.notEmailed)).toBeNull();
  expect(first.queryByText(t.notChecked)).toBeNull();

  const second = await rowOf("رسالة من سارة 2، مشكلة في طلب");
  expect(second.queryByText(t.unread)).toBeNull();
  expect(second.getByText(t.statuses.InProgress)).toBeVisible();
  expect(second.getByText(COLLEAGUE).tagName).toBe("BDI");
  expect(second.getByText(t.notEmailed)).toBeVisible();
  expect(second.getByText(t.notChecked)).toBeVisible();
});

it("finds by phone, and keeps the phone out of the address", async () => {
  const api = open({ messages: [aMessage(1), aMessage(2)] }, "type=Complaint");
  await rowOf("رسالة من سارة 1، شكوى");
  const search = screen.getByRole("searchbox", { name: t.search });
  fireEvent.change(search, { target: { value: " 01000000002 " } });
  fireEvent.keyDown(search, { key: "Enter" });
  await waitFor(() =>
    expect(screen.queryByRole("link", { name: "رسالة من سارة 1، شكوى" })).toBeNull(),
  );
  await rowOf("رسالة من سارة 2، شكوى");
  expect(api.searches()).toContainEqual({
    type: "Complaint",
    q: "01000000002",
    page: 1,
    pageSize: 24,
  });
  expect(api.sent.map(({ path, search: query }) => path + query).join()).not.toContain("01000000");
  expect(JSON.stringify([address.push.mock.calls, address.replace.mock.calls])).not.toContain(
    "01000000",
  );
});

it("counts every status, and keeps spam in its own list", async () => {
  const messages = [
    aMessage(1),
    aMessage(2, { status: "Closed" }),
    aMessage(3, { status: "Spam" }),
  ];
  open({ messages });
  await rowOf("رسالة من سارة 1، شكوى");
  expect(screen.queryByRole("link", { name: /سارة 3/ })).toBeNull();
  expect(screen.queryByText(t.spamLead)).toBeNull();
  const chips = within(screen.getByRole("group", { name: t.statusFilter }));
  // All: without spam, as the list.
  expect(await chips.findByRole("button", { name: "الكل ٢" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(chips.getAllByRole("button").map((chip) => chip.textContent)).toEqual([
    "الكل ٢",
    "جديدة ١",
    "قيد المتابعة ٠",
    "تم الرد ٠",
    "مغلقة ١",
    "مزعجة ١",
  ]);
  fireEvent.click(chips.getByRole("button", { name: "مزعجة ١" }));
  expect(address.push).toHaveBeenCalledWith("/ar/messages?status=Spam", { scroll: false });
});

it("says in the spam list what becomes of it", async () => {
  const api = open({ messages: [aMessage(3, { status: "Spam" })] }, "status=Spam");
  await rowOf("رسالة من سارة 3، شكوى");
  expect(screen.getByText(t.spamLead)).toBeVisible();
  expect(api.searches()).toEqual([{ status: "Spam", page: 1, pageSize: 24 }]);
});

it("filters by topic from the first page on", async () => {
  open({ messages: [aMessage(1)] }, "status=New&page=1");
  await rowOf("رسالة من سارة 1، شكوى");
  fireEvent.change(screen.getByRole("combobox", { name: t.topic }), {
    target: { value: "Other" },
  });
  expect(address.push).toHaveBeenCalledWith("/ar/messages?status=New&type=Other", {
    scroll: false,
  });
});

it.each([
  ["", t.emptyAll],
  ["status=New", t.emptyNew],
  ["status=New&type=Other", t.empty],
  ["status=Replied", t.empty],
])("says why nothing is there (%s)", async (query, text) => {
  open({ messages: [] }, query);
  expect(await screen.findByText(text)).toBeVisible();
});

it("goes back to the last page when this one has become empty", async () => {
  open({ messages: [aMessage(1)] }, "status=New&page=2");
  await waitFor(() =>
    expect(address.replace).toHaveBeenCalledWith("/ar/messages?status=New", { scroll: false }),
  );
});

it("warns while emails do not get through, and only then", async () => {
  open({ messages: [], counts: { emailsFail: true } });
  const warning = (await screen.findByText(t.emailsFail)).closest("[role=status]");
  expect(warning).toHaveTextContent(t.emailsFailLead);
});

it("shows no warning while emails go out", async () => {
  open({ messages: [aMessage(1)] });
  await screen.findByRole("button", { name: "الكل ١" });
  expect(screen.queryByText(t.emailsFail)).toBeNull();
});
