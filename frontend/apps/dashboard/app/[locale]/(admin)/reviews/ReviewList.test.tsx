import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../../../packages/i18n/src/messages/ar.json";
import { showOrders as showWithApi } from "../orders/test-providers";
import { ReviewList } from "./ReviewList";
import { aReview, fakeApi } from "./testing";

const { push, replace, address } = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  address: { query: "" },
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/reviews",
  useSearchParams: () => new URLSearchParams(address.query),
  useRouter: () => ({ push, replace }),
}));

const t = messages.dashboard.reviews;

beforeEach(() => {
  address.query = "";
  push.mockClear();
  replace.mockClear();
});

function show(api: ReturnType<typeof fakeApi>, query = "") {
  address.query = query;
  showWithApi(<ReviewList />, api.answer);
}

const three = () => [aReview(1), aReview(2), aReview(3)];
const comment = (id: number) => screen.findByRole("button", { name: `قماش رائع ${id}` });
const tick = async (id: number) =>
  userEvent.click(await screen.findByRole("checkbox", { name: new RegExp(`سارة ${id}`) }));
const bar = () => screen.getByRole("region", { name: t.bulk });

describe("the list", () => {
  it("asks for the 50 newest comments that wait, and shows what she needs to decide", async () => {
    const api = fakeApi({
      reviews: [
        aReview(1, {
          rating: 2,
          isVerified: true,
          product: { ...aReview(1).product, isVisible: false },
        }),
      ],
    });
    show(api);

    const row = (await comment(1)).closest("tr");
    expect(api.lists()).toEqual([
      { status: "Pending", withComment: "true", page: "1", pageSize: "50" },
    ]);
    const cells = within(row as HTMLElement);
    expect(cells.getByText("فستان 1")).toBeVisible();
    expect(cells.getByText(t.notVisible)).toBeVisible();
    expect(cells.getByRole("img", { name: /٢ من ٥/ })).toBeVisible();
    expect(cells.getByText("سارة 1")).toBeVisible();
    expect(cells.getByText(t.verified)).toBeVisible();
    expect(cells.getByText("٢٠ ديسمبر ٢٠٢٦")).toBeVisible();
    expect(cells.getByText(t.statuses.Pending)).toBeVisible();
  });

  it("says so when nothing waits, and something else when the filters find nothing", async () => {
    show(fakeApi({ reviews: [] }));
    expect(await screen.findByText(t.emptyPending)).toBeVisible();
  });

  it("does not say that nothing waits when only the filters find nothing", async () => {
    show(fakeApi({ reviews: [] }), "stars=1");
    expect(await screen.findByText(t.empty)).toBeVisible();
    expect(screen.queryByText(t.emptyPending)).toBeNull();
  });

  it("names what a deleted account left behind, and a deleted product", async () => {
    show(
      fakeApi({
        reviews: [
          aReview(1, {
            comment: null,
            nameAr: null,
            nameEn: null,
            status: "Approved",
            product: { ...aReview(1).product, isDeleted: true },
          }),
        ],
      }),
      "status=All&withComment=false",
    );
    expect(await screen.findByText(t.deletedAccount)).toBeVisible();
    expect(screen.getByText(t.deletedProduct)).toBeVisible();
    expect(screen.getByRole("button", { name: t.noComment })).toBeVisible();
  });
});

describe("the filters", () => {
  it("are in the address, each change beginning at the first page", async () => {
    const user = userEvent.setup();
    const api = fakeApi({ reviews: three() });
    show(api, "status=All&stars=4&productId=44&page=1");
    await comment(1);
    expect(api.lists()[0]).toEqual({
      stars: "4",
      productId: "44",
      withComment: "true",
      page: "1",
      pageSize: "50",
    });

    await user.click(screen.getByRole("button", { name: new RegExp(t.statuses.Declined) }));
    expect(push.mock.lastCall?.[0]).toBe("/ar/reviews?status=Declined&stars=4&productId=44");
    await user.selectOptions(screen.getByRole("combobox", { name: t.starsFilter }), "2");
    expect(replace.mock.lastCall?.[0]).toBe("/ar/reviews?status=All&stars=2&productId=44");
    await user.click(screen.getByRole("checkbox", { name: t.withComment }));
    expect(replace.mock.lastCall?.[0]).toBe(
      "/ar/reviews?status=All&stars=4&productId=44&withComment=false",
    );
    // The name of the product in the address comes from the API when no row has it.
    const chosen = await screen.findByText("عباية سوداء");
    await user.click(
      within(chosen.closest("li") as HTMLElement).getByRole("button", { name: /عباية سوداء/ }),
    );
    expect(replace.mock.lastCall?.[0]).toBe("/ar/reviews?status=All&stars=4");
  });

  it.each([
    ["", ["٣", "٤٠", "٢", "٤٥"]],
    ["withComment=false", ["٣", "٩٠", "٧", "١٠٠"]],
  ])("count as many as the tabs would show with %j", async (query, shown) => {
    const api = fakeApi({
      reviews: three(),
      counts: {
        withComment: { pending: 3, approved: 40, declined: 2 },
        all: { pending: 3, approved: 90, declined: 7 },
      },
    });
    show(api, query);
    const tabs = within(screen.getByRole("group", { name: t.statusFilter }));
    await tabs.findByText("٣");
    expect(tabs.getAllByRole("button").map((tab) => tab.textContent)).toEqual(
      Object.values(t.statuses).map((name, at) => `${name} ${shown[at]}`),
    );
  });
});

describe("a bulk decision", () => {
  it("sends the ticked reviews with the versions she read, and brings list and counts up to date", async () => {
    const api = fakeApi({ reviews: three() });
    show(api);
    await tick(1);
    await tick(3);
    expect(within(bar()).getByRole("status")).toHaveTextContent("تقييمان محددان");
    await userEvent.click(within(bar()).getByRole("button", { name: t.actions.Approved }));

    expect(await screen.findByText("تم اعتماد تقييمين.")).toBeVisible();
    expect(api.writes()).toEqual([
      {
        path: "/reviews/status",
        body: {
          status: "Approved",
          reviews: [
            { id: 1, version: "V1" },
            { id: 3, version: "V3" },
          ],
        },
      },
    ]);
    await waitFor(() => expect(screen.queryByText("قماش رائع 1")).toBeNull());
    expect(await comment(2)).toBeVisible();
    expect(screen.queryByRole("region", { name: t.bulk })).toBeNull();
    const tabs = within(screen.getByRole("group", { name: t.statusFilter }));
    expect(await tabs.findByText("٢")).toBeVisible();
  });

  it("does not decide on a comment that changed after she ticked it, and says which", async () => {
    const api = fakeApi({ reviews: three() });
    show(api);
    await tick(1);
    await tick(2);
    await tick(3);
    api.meanwhile(1, { comment: "نص آخر" });
    api.remove(2);
    await userEvent.click(within(bar()).getByRole("button", { name: t.actions.Declined }));

    expect(await screen.findByText("تم رفض تقييم واحد.")).toBeVisible();
    const reasons = screen
      .getAllByRole("listitem")
      .map((item) => item.textContent)
      .filter((text) => text.includes("سارة"));
    expect(reasons).toEqual([
      `تقييم سارة 1، فستان 1: ${t.reasons.REVIEW_CHANGED}`,
      `تقييم سارة 2، فستان 2: ${t.reasons.REVIEW_NOT_FOUND}`,
    ]);
    // The new words are there to read, and nothing is ticked any more.
    expect(await screen.findByRole("button", { name: "نص آخر" })).toBeVisible();
    expect(screen.queryByRole("region", { name: t.bulk })).toBeNull();
  });

  it("keeps the ticks when the API cannot be reached", async () => {
    const api = fakeApi({ reviews: three() });
    showWithApi(<ReviewList />, (request) =>
      request.method === "POST"
        ? Promise.resolve(
            Response.json(
              { title: "x", status: 503, code: "UNEXPECTED_ERROR", traceId: "t" },
              { status: 503 },
            ),
          )
        : api.answer(request),
    );
    await tick(2);
    await userEvent.click(within(bar()).getByRole("button", { name: t.actions.Approved }));
    expect(await screen.findByText(messages.dashboard.errors.UNEXPECTED_ERROR)).toBeVisible();
    expect(bar()).toBeVisible();
  });

  it("leaves the keyboard on the row that took the place of the first one", async () => {
    const api = fakeApi({ reviews: three() });
    show(api);
    await tick(2);
    within(bar()).getByRole("button", { name: t.actions.Approved }).focus();
    await userEvent.keyboard("{Enter}");
    await waitFor(async () => expect(await comment(3)).toHaveFocus());
  });
});

it("moves from an emptied page to the one before", async () => {
  address.query = "stars=5&page=3";
  const api = fakeApi({ reviews: [] });
  showWithApi(<ReviewList />, (request) => {
    const url = new URL(request.url);
    return url.pathname.endsWith("/reviews")
      ? Promise.resolve(Response.json({ items: [], page: 3, pageSize: 50, total: 60 }))
      : api.answer(request);
  });
  await waitFor(() => expect(replace.mock.lastCall?.[0]).toBe("/ar/reviews?stars=5&page=2"));
  // Until then it does not say that there is nothing.
  expect(screen.queryByText(t.empty)).toBeNull();
});

it("only shows the reviews to an admin who may not decide", async () => {
  show(fakeApi({ reviews: three(), permissions: ["reviews.read"] }));
  await userEvent.click(await comment(1));
  expect(screen.getByText(t.readOnly)).toBeVisible();
  expect(screen.queryByRole("checkbox", { name: /سارة/ })).toBeNull();
  const drawer = within(screen.getByRole("dialog"));
  expect(drawer.queryByRole("button", { name: t.actions.Approved })).toBeNull();
  expect(drawer.queryByRole("switch")).toBeNull();
  expect(drawer.queryByRole("textbox")).toBeNull();
});
