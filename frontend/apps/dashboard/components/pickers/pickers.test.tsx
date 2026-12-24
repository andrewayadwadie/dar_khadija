import { ApiProvider } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { type ReactNode, useState } from "react";
import { expect, it, vi } from "vitest";
import messages from "../../../../packages/i18n/src/messages/ar.json";
import { CategoryPicker } from "./CategoryPicker";
import { type PickedProduct, ProductPicker } from "./ProductPicker";

const product = (id: number, nameAr: string, more = {}) => ({
  id,
  nameAr,
  nameEn: null,
  price: 900,
  status: "Active",
  cover: null,
  ...more,
});

function show(children: ReactNode, answer: (url: URL) => Response) {
  const asked: URL[] = [];
  render(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <LocaleProvider locale="ar">
        <ApiProvider
          baseUrl="https://api.test"
          fetch={(request) => {
            const url = new URL((request as Request).url);
            asked.push(url);
            return Promise.resolve(answer(url));
          }}
        >
          {children}
        </ApiProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
  return asked;
}

it("finds products by name and keeps what the coupon needs of them", async () => {
  const onChange = vi.fn();
  function Sample() {
    const [value, setValue] = useState<PickedProduct[]>([
      { id: 9, nameAr: "طرحة", nameEn: null, isDeleted: true },
    ]);
    return (
      <ProductPicker
        label="المنتجات"
        max={200}
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange(next);
        }}
      />
    );
  }
  const asked = show(<Sample />, () =>
    Response.json({
      items: [product(1, "عباية"), product(2, "عباية شتوي", { status: "Draft" })],
      page: 1,
      pageSize: 10,
      total: 2,
    }),
  );
  // Nothing is asked before she types.
  expect(asked).toEqual([]);
  expect(screen.getByText("طرحة (محذوف)")).toBeInTheDocument();

  await userEvent.type(screen.getByRole("combobox", { name: "المنتجات" }), "عبا");
  const draft = await screen.findByRole("option", { name: /عباية شتوي/ });
  expect(draft).toHaveTextContent("٩٠٠ ج.م · مسودة");
  expect(asked).toHaveLength(1);
  expect(Object.fromEntries(asked[0]?.searchParams ?? [])).toEqual({
    q: "عبا",
    page: "1",
    pageSize: "10",
  });
  fireEvent.click(draft);
  expect(onChange).toHaveBeenLastCalledWith([
    { id: 9, nameAr: "طرحة", nameEn: null, isDeleted: true },
    { id: 2, nameAr: "عباية شتوي", nameEn: null, isDeleted: false },
  ]);
});

const node = (id: number, nameAr: string, children: unknown[] = []) => ({
  id,
  nameAr,
  nameEn: nameAr,
  children,
});

it("offers every category under its parent's name", async () => {
  const onChange = vi.fn();
  show(<CategoryPicker label="الأقسام" hint="تلميح" value={[3]} onChange={onChange} />, () =>
    Response.json([node(1, "ملابس", [node(2, "فساتين"), node(3, "عبايات")]), node(4, "شنط")]),
  );
  const group = await screen.findByRole("group", { name: "الأقسام" });
  await within(group).findByRole("checkbox", { name: "ملابس › فساتين" });
  expect(within(group).getAllByRole("checkbox")).toHaveLength(4);
  expect(within(group).getByRole("checkbox", { name: "ملابس › عبايات" })).toBeChecked();
  fireEvent.click(within(group).getByRole("checkbox", { name: "شنط" }));
  expect(onChange).toHaveBeenLastCalledWith([3, 4]);
  fireEvent.click(within(group).getByRole("checkbox", { name: "ملابس › عبايات" }));
  expect(onChange).toHaveBeenLastCalledWith([]);
});

it("offers to load the categories again", async () => {
  let fails = true;
  show(<CategoryPicker label="الأقسام" value={[]} onChange={vi.fn()} error="اختاري قسماً" />, () =>
    fails ? Response.json({}, { status: 400 }) : Response.json([node(4, "شنط")]),
  );
  expect(screen.getByRole("group", { name: "الأقسام" })).toHaveAccessibleDescription("اختاري قسماً");
  const retry = await screen.findByRole("button", { name: "إعادة المحاولة" });
  fails = false;
  fireEvent.click(retry);
  await waitFor(() => expect(screen.getByRole("checkbox", { name: "شنط" })).toBeInTheDocument());
});
