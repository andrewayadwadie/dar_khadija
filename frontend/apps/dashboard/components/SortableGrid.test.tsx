import { LocaleProvider } from "@dar-khadija/ui";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ar from "../../../packages/i18n/src/messages/ar.json";
import en from "../../../packages/i18n/src/messages/en.json";
import { SortableGrid } from "./SortableGrid";

const dresses = [
  { id: 11, name: "Linen abaya" },
  { id: 12, name: "Crepe abaya" },
  { id: 13, name: "Chiffon abaya" },
  { id: 14, name: "Satin abaya" },
];
const onReorder = vi.fn();

const ROW = 50;

function Example({ disabled, homeCount }: { disabled?: boolean; homeCount?: number }) {
  const [items, setItems] = useState(dresses);
  return (
    <SortableGrid
      items={items}
      label="Abayas"
      nameOf={(item) => item.name}
      disabled={disabled}
      divider={homeCount ? { after: homeCount, label: "Home row" } : undefined}
      onReorder={(next) => {
        onReorder(next.map(({ id }) => id));
        setItems(next);
      }}
    >
      {(item) => <span data-testid="name">{item.name}</span>}
    </SortableGrid>
  );
}

function open(locale: "ar" | "en" = "en", props: { disabled?: boolean; homeCount?: number } = {}) {
  render(
    <NextIntlClientProvider locale={locale} messages={locale === "ar" ? ar : en}>
      <LocaleProvider locale={locale}>
        <Example {...props} />
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
}

const names = () => screen.getAllByTestId("name").map((name) => name.textContent);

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

beforeEach(() => {
  // jsdom draws nothing, so every card gets a place: one below the other.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    const card = this.closest("li");
    const index = card ? Array.from(card.parentElement?.children ?? []).indexOf(card) : 0;
    return new DOMRect(0, index * ROW, 300, ROW);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  onReorder.mockReset();
});

it("numbers the cards in their order", () => {
  open("ar");

  expect(screen.getAllByTestId("place").map((place) => place.textContent)).toEqual([
    "١",
    "٢",
    "٣",
    "٤",
  ]);
});

describe("move to the top and to the bottom", () => {
  it("moves a card to the top, says so and keeps her on it", async () => {
    open();

    fireEvent.click(screen.getByRole("button", { name: "Move Chiffon abaya to the top" }));

    expect(onReorder.mock.calls).toEqual([[[13, 11, 12, 14]]]);
    expect(names()).toEqual(["Chiffon abaya", "Linen abaya", "Crepe abaya", "Satin abaya"]);
    await heard("Chiffon abaya is now number 1 of 4.");
    // The top button is now off, so she stays on the card's handle.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Move Chiffon abaya" })).toHaveFocus(),
    );
  });

  it("moves a card to the bottom, in Arabic", async () => {
    open("ar");

    fireEvent.click(screen.getByRole("button", { name: "نقل Linen abaya إلى الآخر" }));

    expect(onReorder.mock.calls).toEqual([[[12, 13, 14, 11]]]);
    await heard("Linen abaya الآن في المكان ٤ من ٤.");
  });

  it("has no top button that does nothing", () => {
    open();

    expect(screen.getByRole("button", { name: "Move Linen abaya to the top" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Satin abaya to the bottom" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Satin abaya to the top" })).toBeEnabled();
  });
});

it("moves a card with the keyboard", async () => {
  open();
  screen.getByRole("button", { name: "Move Linen abaya" }).focus();

  await press("Space");
  await heard("Picked up Linen abaya. It is number 1 of 4.");
  await press("ArrowDown");
  await press("Space");
  await heard("Dropped Linen abaya at number 2 of 4.");

  expect(onReorder.mock.calls).toEqual([[[12, 11, 13, 14]]]);
});

it("moves a card straight down a row in a right-to-left grid", async () => {
  // Two columns, the first card on the right, as in Arabic.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    const card = this.closest("li");
    const index = card ? Array.from(card.parentElement?.children ?? []).indexOf(card) : 0;
    return new DOMRect(index % 2 === 0 ? 220 : 0, Math.floor(index / 2) * 200, 200, 180);
  });
  open("ar");
  screen.getByRole("button", { name: "تغيير مكان Linen abaya" }).focus();

  await press("Space");
  await press("ArrowDown");
  await heard("Linen abaya الآن في المكان ٣ من ٤.");
  await press("ArrowLeft");
  await heard("Linen abaya الآن في المكان ٤ من ٤.");
  await press("Space");

  expect(onReorder.mock.calls).toEqual([[[12, 13, 14, 11]]]);
});

it("moves a card with the mouse", async () => {
  open();
  const handle = screen.getByRole("button", { name: "Move Satin abaya" });
  const at = (clientY: number) => ({ clientX: 10, clientY, button: 0, isPrimary: true });

  fireEvent.pointerDown(handle, at(175));
  fireEvent.pointerMove(document, at(150));
  await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
  fireEvent.pointerMove(document, at(20));
  await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
  fireEvent.pointerUp(document, at(20));

  await waitFor(() =>
    expect(names()).toEqual(["Satin abaya", "Linen abaya", "Crepe abaya", "Chiffon abaya"]),
  );
});

it("draws the line after the cards the home page shows", () => {
  open("en", { homeCount: 2 });

  const line = screen.getByText("Home row").closest("li");
  const cards = Array.from(document.querySelectorAll("li"));
  expect(line && cards.indexOf(line)).toBe(2);
});

it("has no line when every card fits on the home page", () => {
  open("en", { homeCount: 8 });

  expect(screen.queryByText("Home row")).not.toBeInTheDocument();
});

it("has no handles or move buttons for someone who may only look", () => {
  open("en", { disabled: true });

  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(names()).toEqual(["Linen abaya", "Crepe abaya", "Chiffon abaya", "Satin abaya"]);
});
