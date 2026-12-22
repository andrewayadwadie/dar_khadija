import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ComponentProps } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import { SearchOverlay } from "./SearchOverlay";
import type { SearchSuggestions } from "./useSearchSuggest";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ push }),
}));

const start: SearchSuggestions = {
  products: [],
  categories: [
    { slug: "dresses", name: "فساتين" },
    { slug: "abayas", name: "عبايات" },
  ],
  popular: [],
  didYouMean: null,
};
const dresses: SearchSuggestions = {
  ...start,
  products: [
    { id: 1, slug: "red-dress", name: "فستان أحمر", image: null, price: 900, compareAtPrice: null },
    { id: 2, slug: "blue-dress", name: "فستان أزرق", image: null, price: 700, compareAtPrice: 950 },
  ],
  categories: [{ slug: "dresses", name: "فساتين" }],
};

let answers: Record<string, SearchSuggestions | number>;
/** The texts that were noted for the team. */
let logged: string[];
const onClose = vi.fn();

beforeEach(() => {
  push.mockReset();
  onClose.mockReset();
  answers = { "": start, فستان: dresses };
  logged = [];
  window.sessionStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  vi.stubGlobal("fetch", async (request: Request) => {
    if (request.method === "POST") {
      logged.push(((await request.json()) as { q: string }).q);
      return new Response(null, { status: 204 });
    }
    const answer = answers[new URL(request.url).searchParams.get("q") ?? ""] ?? start;
    return typeof answer === "number"
      ? Response.json({ code: "RATE_LIMITED", status: answer, title: "" }, { status: answer })
      : Response.json(answer);
  });
});

function show(props: Partial<ComponentProps<typeof SearchOverlay>> = {}) {
  render(
    <NextIntlClientProvider locale="ar" messages={ar} timeZone="Africa/Cairo">
      <QueryClientProvider client={new QueryClient()}>
        <SearchOverlay
          open
          onClose={onClose}
          locale="ar"
          searchHref="/ar/search"
          visit={1}
          {...props}
        />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  return screen.getByRole("combobox", { name: "بحث" });
}

const activeRow = (field: HTMLElement) =>
  document.getElementById(field.getAttribute("aria-activedescendant") ?? "");

it("is a combobox over a named list of links", async () => {
  const field = show({ initialText: "فستان" });
  const list = await screen.findByRole("listbox", { name: "اقتراحات البحث" });
  expect(field).toHaveAttribute("aria-expanded", "true");
  expect(field).toHaveAttribute("aria-controls", list.id);
  expect(field).not.toHaveAttribute("aria-activedescendant");
  const products = within(within(list).getByRole("group", { name: "القطع" }));
  expect(products.getAllByRole("option").map((row) => row.getAttribute("href"))).toEqual([
    "/ar/p/red-dress",
    "/ar/p/blue-dress",
  ]);
  expect(within(list).getByRole("option", { name: "فساتين" })).toHaveAttribute(
    "href",
    "/ar/c/dresses",
  );
  expect(screen.getByRole("link", { name: "عرض كل النتائج" })).toHaveAttribute(
    "href",
    `/ar/search?${new URLSearchParams({ q: "فستان" })}`,
  );
  expect(screen.getByRole("status")).toHaveTextContent("٣ اقتراحات");
});

it("moves through the rows with the arrows, round and round, and opens the active one with Enter", async () => {
  const field = show({ initialText: "فستان" });
  await screen.findByRole("option", { name: /فستان أحمر/ });
  field.focus();
  await userEvent.keyboard("{ArrowDown}");
  expect(activeRow(field)).toHaveTextContent("فستان أحمر");
  expect(activeRow(field)).toHaveAttribute("aria-selected", "true");
  await userEvent.keyboard("{ArrowUp}");
  expect(activeRow(field)).toHaveTextContent("فساتين");
  await userEvent.keyboard("{ArrowDown}{ArrowDown}");
  expect(activeRow(field)).toHaveTextContent("فستان أزرق");
  expect(field).toHaveFocus();

  const pressed = vi.fn((event: Event) => event.preventDefault());
  activeRow(field)?.addEventListener("click", pressed);
  await userEvent.keyboard("{Enter}");
  expect(pressed).toHaveBeenCalledOnce();
  expect(onClose).toHaveBeenCalledOnce();
  expect(push).not.toHaveBeenCalled();
});

it("opens the results page with Enter in the field", async () => {
  const field = show();
  await userEvent.type(field, "  فستان سهرة {Enter}");
  expect(push).toHaveBeenCalledWith(`/ar/search?${new URLSearchParams({ q: "فستان سهرة" })}`);
  expect(onClose).toHaveBeenCalledOnce();
});

it("does nothing with Enter in an empty field, or while letters are still being composed", async () => {
  const field = show();
  await userEvent.type(field, "   {Enter}");
  expect(push).not.toHaveBeenCalled();
  await screen.findAllByRole("option");
  fireEvent.keyDown(field, { key: "ArrowDown", isComposing: true });
  expect(field).not.toHaveAttribute("aria-activedescendant");
});

it("closes with Escape and with its button", async () => {
  show();
  // What the browser sends once Escape has closed a modal dialog.
  fireEvent(screen.getByRole("dialog"), new Event("close"));
  expect(onClose).toHaveBeenCalledOnce();
  await userEvent.click(screen.getByRole("button", { name: "إغلاق" }));
  expect(onClose).toHaveBeenCalledTimes(2);
});

it("starts from the categories when there is no text", async () => {
  show();
  expect((await screen.findAllByRole("option")).map((row) => row.textContent)).toEqual([
    "فساتين",
    "عبايات",
  ]);
  expect(screen.queryByRole("link", { name: "عرض كل النتائج" })).not.toBeInTheDocument();
});

it("says that nothing was found and still offers the categories", async () => {
  answers["كرسي"] = start;
  show({ initialText: "كرسي" });
  expect(await screen.findAllByText("مفيش قطع باسم «كرسي»")).not.toHaveLength(0);
  expect(screen.getAllByRole("option")).toHaveLength(2);
  expect(screen.getByRole("status")).toHaveTextContent("مفيش قطع باسم «كرسي»");
  expect(screen.queryByRole("link", { name: "عرض كل النتائج" })).not.toBeInTheDocument();
});

it("offers the popular searches before she types, above the categories", async () => {
  answers[""] = { ...start, popular: ["عباية سوداء", "فستان سهرة"] };
  show();
  const popular = within(await screen.findByRole("group", { name: "عمليات بحث شائعة" }));
  expect(popular.getAllByRole("option").map((row) => row.getAttribute("href"))).toEqual([
    `/ar/search?${new URLSearchParams({ q: "عباية سوداء" })}`,
    `/ar/search?${new URLSearchParams({ q: "فستان سهرة" })}`,
  ]);
  expect(screen.getAllByRole("option").map((row) => row.textContent)).toEqual([
    "عباية سوداء",
    "فستان سهرة",
    "فساتين",
    "عبايات",
  ]);
});

it("offers the popular searches when nothing is found, and not beside products", async () => {
  answers["كرسي"] = { ...start, popular: ["عباية سوداء"] };
  answers["فستان"] = { ...dresses, popular: ["عباية سوداء"] };
  const field = show({ initialText: "كرسي" });
  expect(await screen.findByRole("option", { name: "عباية سوداء" })).toBeVisible();
  await userEvent.clear(field);
  await userEvent.type(field, "فستان");
  await screen.findByRole("option", { name: /فستان أحمر/ });
  expect(screen.queryByRole("option", { name: "عباية سوداء" })).not.toBeInTheDocument();
});

it("has no popular section without popular searches", async () => {
  show();
  await screen.findAllByRole("option");
  expect(screen.queryByRole("group", { name: "عمليات بحث شائعة" })).not.toBeInTheDocument();
});

it("notes what she typed when she opens a suggestion, and nothing when she typed nothing", async () => {
  const field = show();
  const stay = (row: HTMLElement) =>
    row.addEventListener("click", (event) => event.preventDefault());
  const category = await screen.findByRole("option", { name: "عبايات" });
  stay(category);
  await userEvent.click(category);
  await userEvent.type(field, "فستان");
  const row = await screen.findByRole("option", { name: /فستان أحمر/ });
  expect(logged).toEqual([]);
  stay(row);
  await userEvent.click(row);
  await waitFor(() => expect(logged).toEqual(["فستان"]));
});

it("notes a text without products once she has stopped at it for two seconds", async () => {
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const field = show({ initialText: "كرس" });
  await screen.findAllByText("مفيش قطع باسم «كرس»");
  await wait(1000);
  await userEvent.type(field, "ي");
  await screen.findAllByText("مفيش قطع باسم «كرسي»");
  await wait(1400);
  expect(logged).toEqual([]);
  await waitFor(() => expect(logged).toEqual(["كرسي"]), { timeout: 2000 });
}, 10_000);

it("offers the corrected text, which goes into the field", async () => {
  answers["فستن"] = { ...dresses, didYouMean: "فستان" };
  const field = show({ initialText: "فستن" });
  expect(await screen.findByText("هل تقصدين")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "فستان" }));
  expect(field).toHaveValue("فستان");
  expect(field).toHaveFocus();
  await waitFor(() => expect(screen.queryByText("هل تقصدين")).not.toBeInTheDocument());
});

it("stays usable when the suggestions fail", async () => {
  answers["فستان"] = 429;
  const field = show({ initialText: "فستان" });
  expect(await screen.findAllByText("معرفناش نبحث دلوقتي. جربي تاني بعد لحظات.")).not.toHaveLength(
    0,
  );
  await userEvent.type(field, "{Enter}");
  expect(push).toHaveBeenCalledOnce();
});
