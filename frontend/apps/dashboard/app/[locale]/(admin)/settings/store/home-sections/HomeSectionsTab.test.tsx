import { ApiProvider } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import messages from "../../../../../../../../packages/i18n/src/messages/ar.json";
import { standInForLayout } from "@/components/editor/testing";
import { ToastProvider } from "@/components/ToastProvider";
import type { HomeSectionsSettings } from "./home-sections";
import { HomeSectionsTab } from "./HomeSectionsTab";

const t = messages.dashboard.store;
const h = t.homeSections;
const ROW = 60;

const section = (
  id: number,
  type: HomeSectionsSettings["sections"][number]["type"],
  more: Partial<HomeSectionsSettings["sections"][number]> = {},
) => ({
  id,
  type,
  isVisible: true,
  displayOrder: id,
  titleAr: null,
  titleEn: null,
  subtitleAr: null,
  subtitleEn: null,
  imageUrl: null,
  buttonTextAr: null,
  buttonTextEn: null,
  buttonLink: null,
  itemCount: null,
  version: `00000000000007D${id}`,
  ...more,
});

const saved: HomeSectionsSettings = {
  sections: [
    section(1, "Hero", {
      titleAr: "أناقة مُفصلة لكِ",
      titleEn: "Elegance, tailored for you",
      buttonTextAr: "تسوّقي الجديد",
      buttonTextEn: "Shop new in",
      buttonLink: "/new",
    }),
    section(8, "CategoryTiles"),
    section(2, "BestSellers", { itemCount: 8 }),
    section(3, "CategoryRows", { itemCount: 13 }),
    section(4, "NewIn", { itemCount: 8 }),
    section(5, "CustomerReviews", { itemCount: 6 }),
    section(6, "PromoBand"),
    section(7, "Newsletter", { isVisible: false }),
  ],
  savedAt: null,
  savedBy: null,
};

let saves: { sections: Record<string, unknown>[] }[];
let answer: Response | null;

beforeEach(async () => {
  standInForLayout();
  saves = [];
  answer = null;
  // jsdom draws nothing, so every row gets a place: one below the other.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    const row = this.closest("li");
    const index = row ? Array.from(row.parentElement?.children ?? []).indexOf(row) : 0;
    return new DOMRect(0, index * ROW, 300, ROW);
  });
  render(
    <NextIntlClientProvider locale="ar" messages={messages}>
      <LocaleProvider locale="ar">
        <ToastProvider>
          <ApiProvider
            baseUrl="https://api.test"
            fetch={async (request) => {
              if (request.method !== "PUT") return Response.json(saved);
              const body = (await request.json()) as (typeof saves)[number];
              saves.push(body);
              return answer ?? Response.json(saved);
            }}
          >
            <HomeSectionsTab />
          </ApiProvider>
        </ToastProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
  await screen.findByRole("heading", { name: h.types.Hero });
});

afterEach(() => vi.restoreAllMocks());

const names = () => screen.getAllByRole("heading", { level: 3 }).map((title) => title.textContent);
const save = () => userEvent.click(screen.getByRole("button", { name: t.bar.save }));
function row(name: string) {
  const item = screen.getByRole("heading", { name }).closest("li");
  if (!item) throw new Error(`${name} is not in the list`);
  return item;
}

async function press(code: string) {
  fireEvent.keyDown(document.activeElement ?? document.body, { code });
  await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
}

it("lists the eight sections with what each shows, and which are hidden", () => {
  expect(names()).toEqual(Object.values(h.types));
  expect(within(row(h.types.NewIn)).getByText("أحدث المنتجات المضافة • ٨ منتجات")).toBeVisible();
  expect(
    within(row(h.types.CustomerReviews)).getByText(
      "المميّزة أولاً، ثم أحدث التعليقات المعتمدة بأربع أو خمس نجوم • ٦ تعليقات",
    ),
  ).toBeVisible();
  expect(within(row(h.types.Newsletter)).getByText(h.hidden)).toBeVisible();
  expect(screen.getByRole("button", { name: `إظهار ${h.types.Newsletter}` })).toBeVisible();
});

it("moves reviews above new in with the keyboard, hides the promo band and saves every section in order", async () => {
  screen.getByRole("button", { name: `تغيير مكان ${h.types.CustomerReviews}` }).focus();
  await press("Space");
  await press("ArrowUp");
  await press("Space");
  await waitFor(() => expect(names()[4]).toBe(h.types.CustomerReviews));
  await userEvent.click(screen.getByRole("button", { name: `إخفاء ${h.types.PromoBand}` }));
  await save();

  expect(await screen.findByText(t.saved)).toBeVisible();
  const [body] = saves;
  expect(body?.sections.map(({ id }) => id)).toEqual([1, 8, 2, 3, 5, 4, 6, 7]);
  expect(body?.sections.map(({ isVisible }) => isVisible)).toEqual([
    true,
    true,
    true,
    true,
    true,
    true,
    false,
    false,
  ]);
  expect(body?.sections[0]).toEqual({
    id: 1,
    isVisible: true,
    version: "00000000000007D1",
    titleAr: "أناقة مُفصلة لكِ",
    titleEn: "Elegance, tailored for you",
    subtitleAr: null,
    subtitleEn: null,
    imageUrl: null,
    buttonTextAr: "تسوّقي الجديد",
    buttonTextEn: "Shop new in",
    buttonLink: "/new",
    itemCount: null,
  });
  // Only the fields of each section's own kind are sent.
  expect(body?.sections[4]).toMatchObject({ itemCount: 6, imageUrl: null, buttonLink: null });
  expect(body?.sections[7]).toMatchObject({ itemCount: null, buttonTextAr: null });
});

const drawer = (name: string) => screen.getByRole("dialog", { name: `إعدادات ${name}` });
const done = () => userEvent.click(screen.getByRole("button", { name: h.done }));

it("retitles the tiles and preserves the stored row count without offering a global count", async () => {
  await userEvent.click(screen.getByRole("button", { name: `تعديل ${h.types.CategoryTiles}` }));
  const tiles = drawer(h.types.CategoryTiles);
  expect(within(tiles).getByText(h.noSettings)).toBeVisible();
  await userEvent.type(within(tiles).getByLabelText(h.titleAr), "اختاري القسم");
  await userEvent.type(within(tiles).getByLabelText(h.titleEn), "Choose a category");
  await done();

  expect(within(row(h.types.CategoryRows)).getByText("لكل قسم عدد منتجات خاص به")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: `تعديل ${h.types.CategoryRows}` }));
  expect(drawer(h.types.CategoryRows).querySelector('[inputmode="numeric"]')).toBeNull();
  await done();
  await save();
  expect(await screen.findByText(t.saved)).toBeVisible();
  expect(saves[0]?.sections[1]).toMatchObject({ id: 8, itemCount: null, titleAr: "اختاري القسم" });
  expect(saves[0]?.sections[3]).toMatchObject({ id: 3, itemCount: 13 });
});

it("opens a section's settings in a drawer, with the fields of its kind", async () => {
  await userEvent.click(screen.getByRole("button", { name: `تعديل ${h.types.Hero}` }));

  const hero = drawer(h.types.Hero);
  expect(within(hero).getByLabelText(h.buttonLink)).toHaveValue("/new");
  expect(within(hero).getByText(`${h.heroImage} • ٢٤٠٠×١٠٠٠ بكسل`)).toBeVisible();
  expect(within(hero).queryByLabelText(h.productCount)).toBeNull();
  await userEvent.type(within(hero).getByLabelText(h.titleAr), " دائماً");
  await done();

  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByText(t.bar.unsaved)).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: `تعديل ${h.types.Newsletter}` }));
  expect(within(drawer(h.types.Newsletter)).getByText(h.noSettings)).toBeVisible();
});

it("opens the drawer again to show a mistake, marks the section and saves nothing", async () => {
  await userEvent.click(screen.getByRole("button", { name: `تعديل ${h.types.NewIn}` }));
  await userEvent.clear(screen.getByLabelText(h.productCount));
  await userEvent.type(screen.getByLabelText(h.productCount), "٣٠");
  await done();
  await save();

  const count = await within(await screen.findByRole("dialog")).findByLabelText(h.productCount);
  expect(count).toHaveAccessibleDescription("اختاري عدداً من ٤ إلى ٢٤.");
  expect(within(row(h.types.NewIn)).getByText(h.mistakes)).toBeInTheDocument();
  expect(saves).toEqual([]);
});

it("asks for a whole button: both texts and a link, or none", async () => {
  await userEvent.click(screen.getByRole("button", { name: `تعديل ${h.types.Hero}` }));
  await userEvent.clear(screen.getByLabelText(h.buttonLink));
  await done();
  await save();

  expect(await screen.findByLabelText(h.buttonLink)).toHaveAccessibleDescription(h.buttonTogether);
  expect(saves).toEqual([]);
});

it("opens the section whose field the API refuses", async () => {
  answer = Response.json(
    {
      code: "VALIDATION_FAILED",
      status: 400,
      errors: { "sections[5].itemCount": ["From 3 to 12."] },
    },
    { status: 400 },
  );
  await userEvent.click(screen.getByRole("button", { name: `إخفاء ${h.types.Hero}` }));
  await save();

  expect(await screen.findByLabelText(h.reviewCount)).toHaveAccessibleDescription(t.invalid);
});
