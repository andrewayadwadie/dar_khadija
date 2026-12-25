import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import messages from "../../../../../../packages/i18n/src/messages/ar.json";
import { showOrders as showWithApi } from "../orders/test-providers";
import { BulkBar, BulkResult } from "./BulkBar";
import type { Tab } from "./filters";
import { fakeApi } from "./testing";

const t = messages.dashboard.reviews;
const { answer } = fakeApi({ reviews: [] });

function showBar(tab: Tab, { pending = false } = {}) {
  const onDecide = vi.fn();
  const onClear = vi.fn();
  showWithApi(
    <BulkBar tab={tab} count={12} onDecide={onDecide} onClear={onClear} pending={pending} />,
    answer,
  );
  const bar = within(screen.getByRole("region", { name: t.bulk }));
  return { bar, onDecide, onClear };
}

it.each<[Tab, string[]]>([
  ["Pending", [t.actions.Approved, t.actions.Declined]],
  ["Approved", [t.actions.Declined, t.actions.Pending]],
  ["Declined", [t.actions.Approved, t.actions.Pending]],
  ["All", [t.actions.Approved, t.actions.Declined, t.actions.Pending]],
])("offers on the tab %s what would change something", (tab, offered) => {
  const { bar } = showBar(tab);
  expect(bar.getByRole("status")).toHaveTextContent("١٢ تقييماً محدداً");
  expect(bar.getAllByRole("button").map((button) => button.textContent)).toEqual([...offered, ""]);
});

it("sends one decision at a time, and can let go of the reviews", async () => {
  const { bar, onDecide, onClear } = showBar("All");
  await userEvent.click(bar.getByRole("button", { name: t.actions.Pending }));
  expect(onDecide).toHaveBeenCalledExactlyOnceWith("Pending");
  await userEvent.click(bar.getByRole("button", { name: t.clear }));
  expect(onClear).toHaveBeenCalledOnce();
});

it("waits for the answer before the next decision", () => {
  const { bar } = showBar("Pending", { pending: true });
  expect(bar.getByRole("button", { name: t.actions.Approved })).toBeDisabled();
});

it("says what was done", async () => {
  const onClose = vi.fn();
  showWithApi(
    <BulkResult
      outcome={{ status: "Approved", updated: [1, 2, 3], skipped: [], names: new Map() }}
      onClose={onClose}
    />,
    answer,
  );
  const result = screen.getByText("تم اعتماد ٣ تقييمات.").closest("[role=status]");
  expect(within(result as HTMLElement).queryByRole("list")).toBeNull();
  await userEvent.click(within(result as HTMLElement).getByRole("button"));
  expect(onClose).toHaveBeenCalledOnce();
});

it("gives the reason for each review it left alone, also one it does not know", () => {
  showWithApi(
    <BulkResult
      outcome={{
        status: "Pending",
        updated: [],
        skipped: [
          { id: 4, code: "REVIEW_HAS_NO_COMMENT" },
          { id: 5, code: "SOMETHING_NEW" },
        ],
        names: new Map([[4, "تقييم هدى، فستان"]]),
      }}
      onClose={vi.fn()}
    />,
    answer,
  );
  expect(screen.getByText("لم يتغيّر أي تقييم.")).toBeVisible();
  expect(screen.getByText("تقييمان لم يتغيّرا:")).toBeVisible();
  expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
    `تقييم هدى، فستان: ${t.reasons.REVIEW_HAS_NO_COMMENT}`,
    `#٥: ${messages.dashboard.errors.UNEXPECTED_ERROR}`,
  ]);
});
