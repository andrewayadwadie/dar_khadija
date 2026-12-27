import { useQueryClient } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import messages from "../../../packages/i18n/src/messages/ar.json";
import { showOrders as showWithApi } from "@/app/[locale]/(admin)/orders/test-providers";
import { aMessage, fakeApi as fakeInbox } from "@/app/[locale]/(admin)/messages/testing";
import { aReview, fakeApi } from "@/app/[locale]/(admin)/reviews/testing";
import { Sidebar } from "./Sidebar";
import { OrderList } from "@/app/[locale]/(admin)/orders/OrderList";

vi.mock("next/navigation", () => ({
  usePathname: () => "/ar",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
// Signing out needs the session; the menu itself does not.
vi.mock("@/lib/auth/use-sign-out", () => ({
  useSignOut: () => ({ signOut: vi.fn(), pending: false }),
}));

const { nav } = messages.dashboard;

afterEach(() => void vi.useRealTimers());

const counts = (pending: number) => {
  const own = { pending, approved: 4, declined: 1 };
  return { withComment: own, all: own };
};

it("says beside the reviews how many wait, and asks again every minute", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const api = fakeApi({ reviews: [aReview(1), aReview(2)] });
  showWithApi(<Sidebar />, api.answer);
  const link = await screen.findByRole("link", { name: /٢ بانتظار المراجعة/ });
  expect(link).toHaveAccessibleName(`${nav.reviews} ٢ بانتظار المراجعة`);
  expect(link).toHaveAttribute("href", "/ar/reviews");
  const asked = () => api.sent.filter(({ path }) => path === "/reviews/counts").length;
  expect(asked()).toBe(1);

  api.meanwhile(1, { status: "Approved" });
  await vi.advanceTimersByTimeAsync(59_000);
  expect(asked()).toBe(1);
  await vi.advanceTimersByTimeAsync(2_000);
  expect(await screen.findByRole("link", { name: /١ بانتظار المراجعة/ })).toBeVisible();
  expect(asked()).toBe(2);
});

it("shows no number when nothing waits", async () => {
  const api = fakeApi({ reviews: [], counts: counts(0) });
  showWithApi(<Sidebar />, api.answer);
  const link = await screen.findByRole("link", { name: nav.reviews });
  await waitFor(() => expect(api.sent.some(({ path }) => path === "/reviews/counts")).toBe(true));
  expect(link).toHaveTextContent(nav.reviews);
});

it("does not ask for an admin who may not see reviews", async () => {
  const api = fakeApi({ reviews: [], permissions: ["orders.read"], counts: counts(7) });
  showWithApi(<Sidebar />, api.answer);
  expect(await screen.findByRole("link", { name: nav.orders })).toBeVisible();
  expect(screen.queryByRole("link", { name: /التقييمات/ })).toBeNull();
  expect(api.sent.map(({ path }) => path)).not.toContain("/reviews/counts");
});

it("says beside the messages how many are new, and asks again every minute", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const api = fakeInbox({ messages: [aMessage(1), aMessage(2), aMessage(3, { status: "Spam" })] });
  showWithApi(<Sidebar />, api.answer);
  const link = await screen.findByRole("link", { name: /رسالتان جديدتان/ });
  expect(link).toHaveAccessibleName(`${nav.messages} رسالتان جديدتان`);
  expect(link).toHaveAttribute("href", "/ar/messages");
  expect(api.calls("/messages/counts")).toHaveLength(1);

  api.meanwhile(1, { status: "InProgress" });
  await vi.advanceTimersByTimeAsync(59_000);
  expect(api.calls("/messages/counts")).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(2_000);
  expect(await screen.findByRole("link", { name: /رسالة جديدة/ })).toBeVisible();
  expect(api.calls("/messages/counts")).toHaveLength(2);
});

it("shows no number when no message is new", async () => {
  const api = fakeInbox({ messages: [aMessage(1, { status: "Replied" })] });
  showWithApi(<Sidebar />, api.answer);
  const link = await screen.findByRole("link", { name: nav.messages });
  await waitFor(() => expect(api.calls("/messages/counts")).toHaveLength(1));
  expect(link).toHaveTextContent(nav.messages);
});

it("does not count messages for an admin who may not see them", async () => {
  const api = fakeInbox({ messages: [aMessage(1)], permissions: ["orders.read"] });
  showWithApi(<Sidebar />, api.answer);
  expect(await screen.findByRole("link", { name: nav.orders })).toBeVisible();
  expect(screen.queryByRole("link", { name: /الرسائل/ })).toBeNull();
  expect(api.sent.map(({ path }) => path)).not.toContain("/messages/counts");
});

function ChangeOrder() {
  const client = useQueryClient();
  return (
    <button
      onClick={() =>
        void client.invalidateQueries({ queryKey: ["get", "/api/v1/admin/orders/counts"] })
      }
    >
      change
    </button>
  );
}

function withOrders(list = false) {
  let pending = 3;
  let calls = 0;
  showWithApi(
    <>
      <Sidebar />
      <ChangeOrder />
      {list && <OrderList />}
    </>,
    async (request) => {
      const path = new URL(request.url).pathname;
      if (path.endsWith("/auth/me"))
        return Response.json({ permissions: ["orders.read"], fullName: "ندى", role: "Owner" });
      if (path.endsWith("/orders/counts")) {
        calls++;
        if (pending < 0) return Response.json({ status: 403, code: "FORBIDDEN" }, { status: 403 });
        return Response.json({ byStatus: { Pending: pending }, newestId: 1, late: 0 });
      }
      return Response.json(
        path.endsWith("/governorates") ? [] : { items: [], page: 1, pageSize: 24, total: 0 },
      );
    },
  );
  return {
    calls: () => calls,
    set: (n: number) => {
      pending = n;
    },
  };
}
it("polls pending orders each minute, drops zero, and leaves the link usable after failure", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const api = withOrders();
  const link = await screen.findByRole("link", { name: "الطلبات ٣ طلبات بانتظار التأكيد" });
  api.set(0);
  await act(() => vi.advanceTimersByTimeAsync(59000));
  expect(api.calls()).toBe(1);
  await act(() => vi.advanceTimersByTimeAsync(2000));
  await waitFor(() => expect(link).toHaveAccessibleName(nav.orders));
  api.set(-1);
  fireEvent.click(screen.getByText("change"));
  await waitFor(() => expect(api.calls()).toBe(3));
  expect(link).toHaveAttribute("href", "/ar/orders");
});
it("shares one count request with the order list and refreshes after a change", async () => {
  const api = withOrders(true);
  await screen.findByRole("link", { name: /٣ طلبات بانتظار التأكيد/ });
  expect(api.calls()).toBe(1);
  api.set(2);
  fireEvent.click(screen.getByText("change"));
  expect(await screen.findByRole("link", { name: /طلبان بانتظار التأكيد/ })).toBeVisible();
  expect(api.calls()).toBe(2);
});
