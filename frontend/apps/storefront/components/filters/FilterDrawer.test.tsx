import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import type { ComponentProps } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import type { ProductFacets } from "@/lib/listing";
import { FilterButton } from "./FilterButton";

const all: ProductFacets = {
  total: 30,
  categories: [
    { slug: "dresses", name: "فساتين", count: 20, parent: null },
    { slug: "evening", name: "سهرة", count: 8, parent: "dresses" },
  ],
  types: [],
  ages: [],
  sizes: [
    { code: "M", count: 9 },
    { code: "XL", count: 4 },
  ],
  colors: [
    { slug: "black", name: "أسود", hex: "black", count: 12 },
    { slug: "navy", name: "كحلي", hex: "navy", count: 5 },
  ],
  materials: [{ slug: "crepe", name: "كريب", count: 6 }],
  occasions: [],
  seasons: [],
  fits: [],
  price: { min: 400, max: 2000 },
  inStock: 25,
  onSale: 0,
  isNew: 3,
  bestSeller: 7,
  rating4plus: 2,
};

let network: ReturnType<typeof vi.fn<(request: Request) => Promise<Response>>>;
let updates: UrlUpdateEvent[];

beforeEach(() => {
  updates = [];
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  network = vi.fn(async (request) => {
    const colors = new URL(request.url).searchParams.get("colors");
    return Response.json({ ...all, total: colors ? 12 : 30 });
  });
  vi.stubGlobal("fetch", (request: Request) => network(request));
});

function show(search = "", props: Partial<ComponentProps<typeof FilterButton>> = {}) {
  render(
    <NextIntlClientProvider locale="ar" messages={ar} timeZone="Africa/Cairo">
      <QueryClientProvider client={new QueryClient()}>
        <NuqsTestingAdapter searchParams={search} hasMemory onUrlUpdate={(e) => updates.push(e)}>
          <FilterButton locale="ar" scope={{ category: "dresses" }} {...props} />
        </NuqsTestingAdapter>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

const opener = () => screen.getByRole("button", { name: /^تصفية/ });
async function open() {
  await userEvent.click(opener());
  const drawer = await screen.findByRole("dialog", { name: "تصفية القطع" });
  await within(drawer).findByRole("button", { name: /اللون/ });
  return within(drawer);
}

it("loads nothing before it is opened, then asks for the page's own list", async () => {
  show("sort=newest&page=3");
  expect(network).not.toHaveBeenCalled();
  await open();
  const { searchParams } = new URL(network.mock.calls[0]?.[0].url ?? "");
  expect(Object.fromEntries(searchParams)).toEqual({ lang: "ar", category: "dresses" });
});

it("shows the groups in one order and hides those with nothing to choose", async () => {
  show();
  const drawer = await open();
  const names = drawer
    .getAllByRole("button", { expanded: undefined })
    .filter((button) => button.hasAttribute("aria-expanded"))
    .map((button) => button.textContent);
  expect(names).toEqual(["السعر", "القسم", "المقاس", "اللون", "الخامة"]);
  expect(drawer.getByRole("checkbox", { name: /متوفر/ })).toBeInTheDocument();
  expect(drawer.getByRole("checkbox", { name: /٤ نجوم وأكثر/ })).toBeInTheDocument();
  // No piece is on sale.
  expect(drawer.queryByRole("checkbox", { name: /تخفيضات/ })).not.toBeInTheDocument();
});

it("keeps the page as it is until she applies, while the count follows her choices", async () => {
  show("sort=newest&page=2");
  const drawer = await open();
  expect(drawer.getByRole("button", { name: "عرض ٣٠ نتيجة" })).toBeInTheDocument();

  await userEvent.click(drawer.getByRole("button", { name: /اللون/ }));
  await userEvent.click(drawer.getByRole("checkbox", { name: /أسود/ }));
  expect(await drawer.findByRole("button", { name: "عرض ١٢ نتيجة" })).toBeInTheDocument();
  expect(updates).toHaveLength(0);

  await userEvent.click(drawer.getByRole("button", { name: "عرض ١٢ نتيجة" }));
  await waitFor(() => expect(updates).toHaveLength(1));
  // From page 1 again, in the same order, and as a step that back undoes.
  expect(updates[0]?.searchParams.toString()).toBe("sort=newest&colors=black");
  expect(updates[0]?.options).toMatchObject({ history: "push", shallow: false });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(await screen.findByRole("button", { name: "تصفية، اختيار واحد" })).toBeInTheDocument();
});

it("forgets a draft that was closed", async () => {
  show("colors=navy");
  let drawer = await open();
  // The group of a filter that is on is open from the start.
  expect(drawer.getByRole("checkbox", { name: /كحلي/ })).toBeChecked();
  await userEvent.click(drawer.getByRole("checkbox", { name: /أسود/ }));
  await userEvent.click(drawer.getByRole("button", { name: "إغلاق" }));
  expect(updates).toHaveLength(0);

  drawer = await open();
  expect(drawer.getByRole("checkbox", { name: /كحلي/ })).toBeChecked();
  expect(drawer.getByRole("checkbox", { name: /أسود/ })).not.toBeChecked();
});

it("clears everything at once", async () => {
  show("colors=navy&minPrice=500&onSale=true&sort=price_asc");
  const drawer = await open();
  // It stays although nothing is on sale, so she can take it off.
  expect(drawer.getByRole("checkbox", { name: /تخفيضات/ })).toBeChecked();
  const clear = drawer.getByRole("button", { name: "مسح الكل" });
  await userEvent.click(clear);
  expect(clear).toBeDisabled();
  expect(drawer.getByRole("checkbox", { name: /كحلي/ })).not.toBeChecked();
  await userEvent.click(await drawer.findByRole("button", { name: "عرض ٣٠ نتيجة" }));
  await waitFor(() => expect(updates.at(-1)?.searchParams.toString()).toBe("sort=price_asc"));
});

it("limits the price only where a thumb has left its end", async () => {
  show();
  const drawer = await open();
  fireEvent.change(drawer.getByRole("slider", { name: "إلى" }), { target: { value: "1500" } });
  await userEvent.click(drawer.getByRole("button", { name: /^عرض/ }));
  await waitFor(() => expect(updates[0]?.searchParams.toString()).toBe("maxPrice=1500"));
});

it("leaves out a filter that the page already fixes", async () => {
  show("", { scope: { collection: "best-sellers" }, hide: ["bestSeller"] });
  const drawer = await open();
  expect(drawer.queryByRole("checkbox", { name: /الأكثر مبيعاً/ })).not.toBeInTheDocument();
  expect(drawer.getByRole("checkbox", { name: /وصل حديثاً/ })).toBeInTheDocument();
});

it("offers another try when the filters cannot be read", async () => {
  network.mockResolvedValueOnce(
    Response.json({ code: "RATE_LIMITED", status: 429, title: "" }, { status: 429 }),
  );
  show();
  await userEvent.click(opener());
  expect(await screen.findByRole("alert")).toHaveTextContent("معرفناش نحمّل الاختيارات");
  await userEvent.click(screen.getByRole("button", { name: "جربي تاني" }));
  expect(await screen.findByRole("button", { name: /اللون/ })).toBeInTheDocument();
});
