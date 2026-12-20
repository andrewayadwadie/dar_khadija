import { LocaleProvider } from "@dar-khadija/ui";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ar from "../../../packages/i18n/src/messages/ar.json";
import en from "../../../packages/i18n/src/messages/en.json";
import { SortableTree } from "./SortableTree";

interface Node {
  id: number;
  name: string;
  children: Node[];
}

const node = (id: number, name: string, children: Node[] = []): Node => ({ id, name, children });

const categories = [
  node(1, "Abayas"),
  node(2, "Dresses", [node(21, "Evening"), node(22, "Casual")]),
  node(3, "Bags"),
];
const onReorder = vi.fn();

const ROW = 50;

/** The tree as ids, the way the API takes it: [parent, [children]]. */
const shape = (nodes: Node[]): unknown[] =>
  nodes.map((item) =>
    item.children.length ? [item.id, item.children.map(({ id }) => id)] : item.id,
  );

function Example({ disabled }: { disabled?: boolean }) {
  const [items, setItems] = useState(categories);
  return (
    <SortableTree
      items={items}
      label="Categories"
      nameOf={(item) => item.name}
      disabled={disabled}
      onReorder={(next) => {
        onReorder(shape(next));
        setItems(next);
      }}
    >
      {(item) => <span>{item.name}</span>}
    </SortableTree>
  );
}

function open(locale: "ar" | "en" = "en", disabled = false) {
  render(
    <NextIntlClientProvider locale={locale} messages={locale === "ar" ? ar : en}>
      <LocaleProvider locale={locale}>
        <Example disabled={disabled} />
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
}

const rows = () =>
  screen
    .getAllByRole("listitem")
    .map((item) => `${item.getAttribute("aria-level")}:${item.textContent}`);

/** dnd-kit listens for the next key only a moment after the last one. */
async function press(code: string) {
  fireEvent.keyDown(document.activeElement ?? document.body, { code });
  await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
}

async function heard(text: string) {
  await waitFor(() =>
    expect(screen.getAllByRole("status").map((status) => status.textContent)).toContain(text),
  );
}

function lift(name: string) {
  screen.getByRole("button", { name: `Move ${name}` }).focus();
  return press("Space");
}

beforeEach(() => {
  // jsdom draws nothing, so every row gets a place: one below the other.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    const row = this.closest("li");
    const index = row ? Array.from(row.parentElement?.children ?? []).indexOf(row) : 0;
    return new DOMRect(0, index * ROW, 300, ROW);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  onReorder.mockReset();
});

it("shows children under their parent, one level in", () => {
  open();
  expect(rows()).toEqual(["1:Abayas", "1:Dresses", "2:Evening", "2:Casual", "1:Bags"]);
});

describe("with the keyboard", () => {
  it("moves a main category below another and its children", async () => {
    open();
    await lift("Abayas");
    await heard("Picked up Abayas. It is main category 1 of 3.");
    await press("ArrowDown");
    await press("ArrowDown");
    await press("ArrowDown");
    await heard("Abayas is now a main category, number 2 of 3.");
    expect(onReorder, "only on drop").not.toHaveBeenCalled();
    await press("Space");

    await heard("Dropped Abayas as main category 2 of 3.");
    expect(onReorder.mock.calls).toEqual([[[[2, [21, 22]], 1, 3]]]);
    expect(rows()).toEqual(["1:Dresses", "2:Evening", "2:Casual", "1:Abayas", "1:Bags"]);
  });

  it("moves a child under another parent", async () => {
    open();
    await lift("Casual");
    await press("ArrowDown");
    await heard("Casual is now under Bags, number 1 of 1.");
    await press("Space");

    await heard("Dropped Casual under Bags, number 1 of 1.");
    expect(onReorder.mock.calls).toEqual([[[1, [2, [21]], [3, [22]]]]]);
  });

  it("brings a child to the main level with the side arrow", async () => {
    open();
    await lift("Casual");
    await press("ArrowDown");
    await press("ArrowLeft");
    await heard("Casual is now a main category, number 4 of 4.");
    await press("Space");

    expect(onReorder.mock.calls).toEqual([[[1, [2, [21]], 3, 22]]]);
  });

  it("puts a main category under the one above it with the side arrow", async () => {
    open();
    await lift("Abayas");
    await press("ArrowDown");
    await press("ArrowDown");
    await press("ArrowDown");
    await press("ArrowDown");
    await press("ArrowRight");
    await heard("Abayas is now under Bags, number 1 of 1.");
    await press("Space");

    expect(onReorder.mock.calls).toEqual([
      [
        [
          [2, [21, 22]],
          [3, [1]],
        ],
      ],
    ]);
  });

  it("refuses a third level and says why", async () => {
    open();
    await lift("Bags");
    await press("ArrowUp");
    await press("ArrowRight");
    await press("ArrowRight");
    await heard("Bags can’t go here: categories have two levels at most.");
    await press("Space");

    expect(onReorder).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Bags can’t go here: categories have two levels at most.",
    );
    expect(rows()).toEqual(["1:Abayas", "1:Dresses", "2:Evening", "2:Casual", "1:Bags"]);
  });

  it("refuses to put a category that has children under another", async () => {
    open();
    await lift("Dresses");
    await press("ArrowRight");
    await press("Space");

    expect(onReorder).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Dresses has categories under it, so it can’t go under another one: two levels at most.",
    );
  });

  it("puts the category back on Escape", async () => {
    open();
    await lift("Abayas");
    await press("ArrowDown");
    await press("Escape");

    await heard("Move cancelled. Abayas is back in its place.");
    expect(onReorder).not.toHaveBeenCalled();
  });

  it("reports nothing when the category is dropped where it was", async () => {
    open();
    await lift("Evening");
    await press("Space");

    expect(onReorder).not.toHaveBeenCalled();
  });

  it("says it in Arabic, where the side arrows point the other way", async () => {
    open("ar");
    screen.getByRole("button", { name: "تغيير مكان Bags" }).focus();
    await press("Space");
    await heard("تم رفع Bags. هو القسم الرئيسي ٣ من ٣.");
    await press("ArrowLeft");
    await heard("Bags الآن تحت Dresses، في المكان ٣ من ٣.");
    await press("Space");

    await heard("تم تثبيت Bags تحت Dresses، في المكان ٣ من ٣.");
    expect(onReorder.mock.calls).toEqual([[[1, [2, [21, 22, 3]]]]]);
  });
});

it("hides and shows the children of a parent", () => {
  open();
  const toggle = screen.getByRole("button", { name: "Hide the categories under Dresses" });
  expect(toggle).toHaveAttribute("aria-expanded", "true");

  fireEvent.click(toggle);

  expect(rows()).toEqual(["1:Abayas", "1:Dresses", "1:Bags"]);
  fireEvent.click(screen.getByRole("button", { name: "Show the categories under Dresses" }));
  expect(rows()).toHaveLength(5);
});

it("has no handles for admins who may only look", () => {
  open("en", true);
  expect(screen.queryByRole("button", { name: /^Move/ })).toBeNull();
  expect(rows()).toHaveLength(5);
});
