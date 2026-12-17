import { LocaleProvider } from "@dar-khadija/ui";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ar from "../../../packages/i18n/src/messages/ar.json";
import en from "../../../packages/i18n/src/messages/en.json";
import { SortableList } from "./SortableList";

const links = [
  { id: 7, name: "Facebook" },
  { id: 3, name: "Instagram" },
  { id: 5, name: "TikTok" },
];
const onReorder = vi.fn();

const ROW = 50;

function Example({ disabled }: { disabled?: boolean }) {
  const [items, setItems] = useState(links);
  return (
    <SortableList
      items={items}
      label="Links"
      nameOf={(item) => item.name}
      disabled={disabled}
      onReorder={(next) => {
        onReorder(next.map(({ id }) => id));
        setItems(next);
      }}
    >
      {(item) => <span>{item.name}</span>}
    </SortableList>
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

const names = () => screen.getAllByRole("listitem").map((item) => item.textContent);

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

describe("with the keyboard", () => {
  it("moves an item down and says where it is", async () => {
    open();
    screen.getByRole("button", { name: "Move Facebook" }).focus();

    await press("Space");
    await heard("Picked up Facebook. It is number 1 of 3.");
    await press("ArrowDown");
    await heard("Facebook is now number 2 of 3.");
    expect(onReorder, "only on drop").not.toHaveBeenCalled();
    await press("Space");
    await heard("Dropped Facebook at number 2 of 3.");

    expect(onReorder.mock.calls).toEqual([[[3, 7, 5]]]);
    expect(names()).toEqual(["Instagram", "Facebook", "TikTok"]);
  });

  it("says it in Arabic, with Arabic digits", async () => {
    open("ar");
    screen.getByRole("button", { name: "تغيير مكان TikTok" }).focus();

    await press("Space");
    await heard("تم رفع TikTok. مكانه ٣ من ٣.");
    await press("ArrowUp");
    await heard("TikTok الآن في المكان ٢ من ٣.");
    await press("Space");

    expect(names()).toEqual(["Facebook", "TikTok", "Instagram"]);
  });

  it("puts the item back on Escape", async () => {
    open();
    screen.getByRole("button", { name: "Move Facebook" }).focus();

    await press("Space");
    await press("ArrowDown");
    await press("Escape");

    await heard("Move cancelled. Facebook is back in its place.");
    expect(onReorder).not.toHaveBeenCalled();
    expect(names()).toEqual(["Facebook", "Instagram", "TikTok"]);
  });

  it("reports nothing when the item is dropped where it was", async () => {
    open();
    screen.getByRole("button", { name: "Move Facebook" }).focus();

    await press("Space");
    await press("Space");

    expect(onReorder).not.toHaveBeenCalled();
  });
});

it("moves an item with the mouse", async () => {
  open();
  const handle = screen.getByRole("button", { name: "Move TikTok" });
  const at = (clientY: number) => ({ clientX: 10, clientY, button: 0, isPrimary: true });

  fireEvent.pointerDown(handle, at(125));
  fireEvent.pointerMove(document, at(100));
  await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
  fireEvent.pointerMove(document, at(20));
  await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
  fireEvent.pointerUp(document, at(20));

  await waitFor(() => expect(names()).toEqual(["TikTok", "Facebook", "Instagram"]));
});

it("explains the keys to screen readers in the page's language", () => {
  open("ar");

  const handle = screen.getByRole("button", { name: "تغيير مكان Facebook" });
  expect(handle).toHaveAccessibleDescription(ar.dashboard.sortable.instructions);
  expect(handle).toHaveAttribute("aria-roledescription", "عنصر قابل للترتيب");
});

it("has no handles for someone who may only look", () => {
  open("en", true);

  expect(screen.queryByRole("button")).not.toBeInTheDocument();
  expect(names()).toEqual(["Facebook", "Instagram", "TikTok"]);
});
