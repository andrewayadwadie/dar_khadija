import { LocaleProvider } from "@dar-khadija/ui";
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { expect, it, vi } from "vitest";
import messages from "../../../../../../packages/i18n/src/messages/ar.json";
import { NewOrders, ordersCountsOptions } from "./NewOrders";

it("waits for an explicit action before asking the list to move", () => {
  const refresh = vi.fn();
  const view = (newestId: number, seenId: number) => (
    <NextIntlClientProvider locale="ar" messages={messages}>
      <LocaleProvider locale="ar">
        <NewOrders newestId={newestId} seenId={seenId} onRefresh={refresh} />
      </LocaleProvider>
    </NextIntlClientProvider>
  );
  const { rerender } = render(view(4, 4));
  expect(screen.queryByText("طلبات جديدة")).toBeNull();
  rerender(view(5, 4));
  expect(screen.getByText("طلبات جديدة")).toBeVisible();
  expect(refresh).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "عرض الطلبات الجديدة" }));
  expect(refresh).toHaveBeenCalledOnce();
  rerender(view(5, 5));
  expect(screen.queryByText("طلبات جديدة")).toBeNull();
});

it("lets TanStack Query poll every 20 seconds only in foreground tabs", () => {
  expect(ordersCountsOptions.refetchInterval).toBe(20_000);
  expect(ordersCountsOptions.refetchIntervalInBackground).toBe(false);
});
