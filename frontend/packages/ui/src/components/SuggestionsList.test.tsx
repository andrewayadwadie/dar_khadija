import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SuggestionsList, suggestionElementId } from "./SuggestionsList";

const groups = [
  {
    id: "products",
    label: "القطع",
    items: [
      { id: "p1", label: "فستان أحمر", href: "/ar/p/red", image: null, price: 700, compareAt: 950 },
      { id: "p2", label: "فستان أزرق", href: "/ar/p/blue", image: <span /> },
    ],
  },
  { id: "popular", label: "الأكثر بحثاً", items: [] },
  { id: "categories", label: "الأقسام", items: [{ id: "c1", label: "فساتين", href: "/ar/c/d" }] },
];

it("lists the groups that have rows, each named by its title", () => {
  render(<SuggestionsList id="list" label="اقتراحات" groups={groups} />);
  const list = within(screen.getByRole("listbox", { name: "اقتراحات" }));
  expect(list.getAllByRole("group")).toHaveLength(2);
  expect(within(list.getByRole("group", { name: "القطع" })).getAllByRole("option")).toHaveLength(2);
  expect(list.queryByText("الأكثر بحثاً")).not.toBeInTheDocument();
  expect(list.getByRole("option", { name: /فستان أحمر/ })).toHaveTextContent("٧٠٠");
});

it("marks only the active row, which the field points at", () => {
  render(<SuggestionsList id="list" label="اقتراحات" groups={groups} activeId="p2" />);
  const active = screen.getByRole("option", { selected: true });
  expect(active).toHaveTextContent("فستان أزرق");
  expect(active).toHaveAttribute("id", suggestionElementId("list", "p2"));
  // The focus stays in the field.
  for (const row of screen.getAllByRole("option")) expect(row).toHaveAttribute("tabindex", "-1");
});

it("tells which row was pressed", () => {
  const onSelect = vi.fn((_: unknown, event: { preventDefault: () => void }) =>
    event.preventDefault(),
  );
  render(<SuggestionsList id="list" label="اقتراحات" groups={groups} onSelect={onSelect} />);
  fireEvent.click(screen.getByRole("option", { name: "فساتين" }));
  expect(onSelect).toHaveBeenCalledWith(groups[2]?.items[0], expect.anything());
});

it("shows placeholders while loading, and what to say when there is nothing", () => {
  const { rerender } = render(<SuggestionsList id="list" label="اقتراحات" groups={[]} loading />);
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  rerender(<SuggestionsList id="list" label="اقتراحات" groups={[]} empty={<p>مفيش نتائج</p>} />);
  expect(screen.getByText("مفيش نتائج")).toBeVisible();
  expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
});
