import { LocaleProvider } from "@dar-khadija/ui";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { type ComponentProps, useState } from "react";
import { expect, it, vi } from "vitest";
import messages from "../../../packages/i18n/src/messages/ar.json";
import { type Column, DataTable, pageList } from "./DataTable";

interface Row {
  id: number;
  name: string;
  price: number;
}

const t = messages.dashboard.table;
const rows: Row[] = [
  { id: 1, name: "فستان سهرة", price: 1450 },
  { id: 2, name: "عباية كتان", price: 980 },
];
const columns: Column<Row>[] = [
  { id: "name", header: "المنتج", cell: ({ name }) => name, sortable: ["asc"] },
  { id: "price", header: "السعر", cell: ({ price }) => price, sortable: ["asc", "desc"] },
];

function show(props: Partial<ComponentProps<typeof DataTable<Row>>> = {}) {
  return render(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <LocaleProvider locale="ar">
        <DataTable<Row>
          caption="المنتجات"
          columns={columns}
          rows={rows}
          rowKey={({ id }) => id}
          empty="لا توجد منتجات"
          {...props}
        />
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
}

const header = (name: string) => screen.getByRole("columnheader", { name });

it("is a named table with a header per column and a row per item", () => {
  show();
  const table = screen.getByRole("table", { name: "المنتجات" });
  expect(within(table).getAllByRole("columnheader")).toHaveLength(2);
  expect(within(table).getAllByRole("row")).toHaveLength(3);
  expect(within(table).getByRole("cell", { name: "عباية كتان" })).toBeVisible();
});

it("sorts a column up, then down, then back to the API's own order", async () => {
  const onSortingChange = vi.fn();
  const { rerender } = show({ onSortingChange });
  expect(header("السعر")).not.toHaveAttribute("aria-sort");
  await userEvent.click(within(header("السعر")).getByRole("button"));
  expect(onSortingChange).toHaveBeenLastCalledWith({ id: "price", desc: false });

  const again = (sorting: { id: string; desc: boolean }) =>
    rerender(
      <NextIntlClientProvider locale="ar" messages={messages}>
        <LocaleProvider locale="ar">
          <DataTable<Row>
            caption="المنتجات"
            columns={columns}
            rows={rows}
            rowKey={({ id }) => id}
            empty="لا توجد منتجات"
            sorting={sorting}
            onSortingChange={onSortingChange}
          />
        </LocaleProvider>
      </NextIntlClientProvider>,
    );
  again({ id: "price", desc: false });
  expect(header("السعر")).toHaveAttribute("aria-sort", "ascending");
  await userEvent.click(within(header("السعر")).getByRole("button"));
  expect(onSortingChange).toHaveBeenLastCalledWith({ id: "price", desc: true });

  again({ id: "price", desc: true });
  expect(header("السعر")).toHaveAttribute("aria-sort", "descending");
  await userEvent.click(within(header("السعر")).getByRole("button"));
  expect(onSortingChange).toHaveBeenLastCalledWith(null);
});

it("goes back to no order from a column that sorts one way only", async () => {
  const onSortingChange = vi.fn();
  show({ sorting: { id: "name", desc: false }, onSortingChange });
  await userEvent.click(within(header("المنتج")).getByRole("button"));
  expect(onSortingChange).toHaveBeenLastCalledWith(null);
});

it("has no sort buttons when nothing listens to them", () => {
  show();
  expect(within(header("السعر")).queryByRole("button")).toBeNull();
});

it("selects rows one by one and all on the page, and says when only some are", async () => {
  const onChange = vi.fn();
  const { rerender } = show({
    selection: { selected: [], onChange, rowLabel: ({ name }) => name },
  });
  await userEvent.click(screen.getByRole("checkbox", { name: "تحديد عباية كتان" }));
  expect(onChange).toHaveBeenLastCalledWith([2]);

  rerender(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <LocaleProvider locale="ar">
        <DataTable<Row>
          caption="المنتجات"
          columns={columns}
          rows={rows}
          rowKey={({ id }) => id}
          empty="لا توجد منتجات"
          // 7 is on another page and stays selected.
          selection={{ selected: [7, 2], onChange, rowLabel: ({ name }) => name }}
        />
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
  const all = screen.getByRole("checkbox", { name: t.selectAll });
  expect(all).toHaveProperty("indeterminate", true);
  expect(screen.getByRole("checkbox", { name: "تحديد عباية كتان" })).toBeChecked();
  await userEvent.click(all);
  expect(onChange).toHaveBeenLastCalledWith([7, 2, 1]);
});

it("clears the page's rows when all of them are selected", async () => {
  const onChange = vi.fn();
  show({ selection: { selected: [1, 2, 7], onChange, rowLabel: ({ name }) => name } });
  const all = screen.getByRole("checkbox", { name: t.selectAll });
  expect(all).toBeChecked();
  await userEvent.click(all);
  expect(onChange).toHaveBeenLastCalledWith([7]);
});

it("pages with links and counts in Arabic-Indic digits", () => {
  show({ paging: { page: 1, pageSize: 2, total: 30, href: (page) => `/ar/catalog?page=${page}` } });
  const pages = screen.getByRole("navigation", { name: "صفحات جدول: المنتجات" });
  expect(within(pages).getByText("عرض ١–٢ من ٣٠")).toBeVisible();
  expect(within(pages).getByRole("button", { name: t.previous })).toBeDisabled();
  expect(within(pages).getByRole("link", { name: t.next })).toHaveAttribute(
    "href",
    "/ar/catalog?page=2",
  );
  expect(within(pages).getByText("١")).toHaveAttribute("aria-current", "page");
  expect(within(pages).getByRole("link", { name: "الصفحة ١٥" })).toHaveAttribute(
    "href",
    "/ar/catalog?page=15",
  );
});

it("has no next page after the last one", () => {
  show({ paging: { page: 15, pageSize: 2, total: 30, href: (page) => `?page=${page}` } });
  expect(screen.getByText("عرض ٢٩–٣٠ من ٣٠")).toBeVisible();
  expect(screen.getByRole("button", { name: t.next })).toBeDisabled();
  expect(screen.getByRole("link", { name: t.previous })).toHaveAttribute("href", "?page=14");
});

it("offers the first and last pages and the ones next to this one", () => {
  expect(pageList(1, 1)).toEqual([1]);
  expect(pageList(1, 16)).toEqual([1, 2, null, 16]);
  expect(pageList(8, 16)).toEqual([1, null, 7, 8, 9, null, 16]);
  expect(pageList(3, 16)).toEqual([1, 2, 3, 4, null, 16]);
  expect(pageList(16, 16)).toEqual([1, null, 15, 16]);
});

it("shows placeholders while loading, not the empty message", () => {
  show({ rows: [], loading: true });
  expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
  expect(screen.queryByText("لا توجد منتجات")).toBeNull();
});

it("says when there is nothing, across every column with the selection one", () => {
  show({ rows: [], selection: { selected: [], onChange: vi.fn(), rowLabel: ({ name }) => name } });
  expect(screen.getByRole("cell", { name: "لا توجد منتجات" })).toHaveAttribute("colspan", "3");
  expect(screen.getByRole("checkbox", { name: t.selectAll })).toBeDisabled();
});

it("says when the rows could not be loaded and tries again", async () => {
  const onRetry = vi.fn();
  show({
    rows: [],
    error: true,
    onRetry,
    paging: { page: 1, pageSize: 2, total: 0, href: String },
  });
  expect(screen.getByText(messages.dashboard.common.loadFailed)).toBeVisible();
  expect(screen.queryByText("لا توجد منتجات")).toBeNull();
  expect(screen.queryByRole("navigation")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: messages.dashboard.common.retry }));
  expect(onRetry).toHaveBeenCalledOnce();
});

it("keeps what is in a cell when the page makes its columns anew", async () => {
  function Counter() {
    const [presses, setPresses] = useState(0);
    return <button onClick={() => setPresses(presses + 1)}>{`ضغطات ${presses}`}</button>;
  }
  const fresh = (): Column<Row>[] => [{ id: "count", header: "العدد", cell: () => <Counter /> }];
  const table = () => (
    <NextIntlClientProvider locale="ar" messages={messages}>
      <LocaleProvider locale="ar">
        <DataTable<Row>
          caption="المنتجات"
          columns={fresh()}
          rows={rows.slice(0, 1)}
          rowKey={({ id }) => id}
          empty="لا توجد منتجات"
        />
      </LocaleProvider>
    </NextIntlClientProvider>
  );
  const { rerender } = render(table());
  await userEvent.click(screen.getByRole("button", { name: "ضغطات 0" }));
  rerender(table());
  expect(screen.getByRole("button", { name: "ضغطات 1" })).toHaveFocus();
});

it("labels the report total separately and excludes it from the page range", () => {
  show({
    cards: true,
    summary: ["الإجمالي", "٢٤٣٠"],
    paging: { page: 1, pageSize: 2, total: 30, href: String },
  });
  expect(screen.getByRole("rowheader", { name: "الإجمالي" }).closest("tr")).toHaveTextContent(
    "٢٤٣٠",
  );
  expect(screen.getByRole("status")).toHaveTextContent("عرض ١–٢ من ٣٠");
});
