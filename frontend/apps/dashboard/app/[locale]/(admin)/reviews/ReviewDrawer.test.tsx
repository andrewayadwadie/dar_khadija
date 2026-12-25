import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../../../../packages/i18n/src/messages/ar.json";
import { showOrders as showWithApi } from "../orders/test-providers";
import { ReviewList } from "./ReviewList";
import { aReview, fakeApi } from "./testing";

vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/reviews",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const t = messages.dashboard.reviews;
const errors = messages.dashboard.errors;

/** In the list, so that what the drawer changes is seen there too. */
async function open(api: ReturnType<typeof fakeApi>, name: string | RegExp = "قماش رائع 1") {
  showWithApi(<ReviewList />, api.answer);
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name }));
  return { user, drawer: within(await screen.findByRole("dialog")) };
}

const button = (name: string) => screen.getByRole("button", { name });
const press = async (name: string) =>
  userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name }));

beforeEach(() => vi.clearAllMocks());

it("shows the whole comment, whose it is and for what", async () => {
  const long = "سطر أول\nسطر ثانٍ ".repeat(30).trim();
  const { drawer } = await open(
    fakeApi({ reviews: [aReview(1, { comment: long, isVerified: true, rating: 4 })] }),
    /سطر أول/,
  );
  expect(drawer.getByRole("heading", { name: "تقييم سارة 1" })).toBeVisible();
  expect(drawer.getByText((_, element) => element?.textContent === long)).toBeVisible();
  expect(drawer.getByText("فستان 1")).toBeVisible();
  expect(drawer.getByText(t.verified)).toBeVisible();
  expect(drawer.getByRole("img", { name: /٤ من ٥/ })).toBeVisible();
});

describe("a decision", () => {
  it("offers only the other two, and none that waits without a comment", async () => {
    const { drawer } = await open(fakeApi({ reviews: [aReview(1)] }));
    expect(drawer.getByRole("button", { name: t.actions.Approved })).toBeVisible();
    expect(drawer.getByRole("button", { name: t.actions.Declined })).toBeVisible();
    expect(drawer.queryByRole("button", { name: t.actions.Pending })).toBeNull();
  });

  it("of stars without a comment is only whether they count", async () => {
    const { drawer } = await open(
      fakeApi({ reviews: [aReview(1, { comment: null })] }),
      t.noComment,
    );
    expect(drawer.queryByRole("button", { name: t.actions.Pending })).toBeNull();
    // There is nothing to show on the home page.
    expect(drawer.queryByRole("switch")).toBeNull();
  });

  it("stays open to be featured, and names who decided", async () => {
    const api = fakeApi({ reviews: [aReview(1), aReview(2)] });
    const { drawer } = await open(api);
    const feature = drawer.getByRole("switch", { name: t.drawer.feature });
    expect(feature).toBeDisabled();
    expect(drawer.getByText(t.drawer.approveFirst)).toBeVisible();

    await press(t.actions.Approved);
    const decision = await drawer.findByText(
      (_, element) =>
        element?.tagName === "P" && element.textContent === "القرار: معتمد، منى، ٢٥ ديسمبر ٢٠٢٦",
    );
    // The button is gone, so the keyboard is on what it did.
    await waitFor(() => expect(decision.parentElement).toHaveFocus());
    expect(drawer.getByText(t.drawer.featureHint)).toBeVisible();

    await userEvent.click(feature);
    await waitFor(() => expect(feature).toBeChecked());
    expect(drawer.getByText(t.featured)).toBeVisible();
    expect(api.writes().map(({ body }) => body)).toEqual([
      { status: "Approved", reviews: [{ id: 1, version: "V1" }] },
      { isFeatured: true, version: "N1" },
    ]);
    // It left the list of what waits.
    await waitFor(() => expect(screen.queryByRole("button", { name: "قماش رائع 1" })).toBeNull());
  });

  it("gives the keyboard to the next review once the drawer closes", async () => {
    const api = fakeApi({ reviews: [aReview(1), aReview(2)] });
    const { user } = await open(api);
    await press(t.actions.Declined);
    await waitFor(() => expect(screen.queryByRole("button", { name: "قماش رائع 1" })).toBeNull());
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "إغلاق" }));
    await waitFor(() => expect(button("قماش رائع 2")).toHaveFocus());
  });

  it("is not made on words she has not read", async () => {
    const api = fakeApi({ reviews: [aReview(1)] });
    const { drawer } = await open(api);
    api.meanwhile(1, { comment: "كلام جديد" });
    await press(t.actions.Approved);

    expect(await drawer.findByRole("alert")).toHaveTextContent(t.drawer.stale);
    expect(drawer.getByRole("button", { name: t.actions.Approved })).toBeDisabled();
    expect(drawer.getByRole("button", { name: t.drawer.saveNote })).toBeDisabled();
    await press(t.drawer.reload);

    expect(await drawer.findByText("كلام جديد")).toBeVisible();
    expect(drawer.queryByRole("alert")).toBeNull();
    await press(t.actions.Approved);
    await waitFor(() => expect(drawer.getByText(t.statuses.Approved)).toBeVisible());
  });

  it("cannot be made on a review that she deleted", async () => {
    const api = fakeApi({ reviews: [aReview(1)] });
    const { drawer } = await open(api);
    api.remove(1);
    await press(t.actions.Approved);
    expect(await drawer.findByRole("alert")).toHaveTextContent(errors.REVIEW_NOT_FOUND);
    expect(drawer.queryByRole("button", { name: t.actions.Approved })).toBeNull();
    expect(drawer.queryByRole("button", { name: t.drawer.reload })).toBeNull();
  });
});

describe("the note", () => {
  it("is saved with the version she read, and says so", async () => {
    const api = fakeApi({ reviews: [aReview(1, { internalNote: "قديمة" })] });
    const { user, drawer } = await open(api);
    const field = drawer.getByRole("textbox", { name: t.drawer.note });
    expect(field).toHaveValue("قديمة");
    await user.clear(field);
    await user.type(field, " اتصلي بها ");
    await press(t.drawer.saveNote);
    expect(await screen.findByText(t.drawer.noteSaved)).toBeVisible();
    expect(field).toHaveValue("اتصلي بها");

    await user.clear(field);
    await press(t.drawer.saveNote);
    await waitFor(() =>
      expect(api.writes().map(({ body }) => body)).toEqual([
        { note: "اتصلي بها", version: "V1" },
        { note: null, version: "N1" },
      ]),
    );
  });

  it("is not lost when the review changed meanwhile", async () => {
    const api = fakeApi({ reviews: [aReview(1)] });
    const { user, drawer } = await open(api);
    await user.type(drawer.getByRole("textbox", { name: t.drawer.note }), "اتصلي بها");
    api.meanwhile(1, { rating: 1 });
    await press(t.drawer.saveNote);
    expect(await drawer.findByRole("alert")).toHaveTextContent(t.drawer.stale);
    await press(t.drawer.reload);
    expect(await drawer.findByRole("img", { name: /١ من ٥/ })).toBeVisible();
    expect(drawer.getByRole("textbox", { name: t.drawer.note })).toHaveValue("اتصلي بها");
    await press(t.drawer.saveNote);
    expect(await screen.findByText(t.drawer.noteSaved)).toBeVisible();
  });

  it("cannot be left on what a deleted account left behind", async () => {
    const { drawer } = await open(
      fakeApi({ reviews: [aReview(1, { comment: null, nameAr: null, nameEn: null })] }),
      t.noComment,
    );
    expect(drawer.getByRole("heading", { name: `تقييم ${t.deletedAccount}` })).toBeVisible();
    expect(drawer.queryByRole("textbox")).toBeNull();
  });
});

it("counts a tick for the words she has read since", async () => {
  const api = fakeApi({ reviews: [aReview(1)] });
  showWithApi(<ReviewList />, api.answer);
  await userEvent.click(await screen.findByRole("checkbox", { name: /سارة 1/ }));
  api.meanwhile(1, { comment: "كلام جديد" });
  await userEvent.click(button("قماش رائع 1"));
  await press(t.actions.Approved);
  await screen.findByRole("alert");
  await press(t.drawer.reload);
  await within(screen.getByRole("dialog")).findByText("كلام جديد");
  await press("إغلاق");

  await userEvent.click(
    within(screen.getByRole("region", { name: t.bulk })).getByRole("button", {
      name: t.actions.Approved,
    }),
  );
  expect(await screen.findByText("تم اعتماد تقييم واحد.")).toBeVisible();
});

it("lets go of a ticked review that she decided on here", async () => {
  const api = fakeApi({ reviews: [aReview(1), aReview(2)] });
  showWithApi(<ReviewList />, api.answer);
  for (const id of [1, 2])
    await userEvent.click(await screen.findByRole("checkbox", { name: new RegExp(`سارة ${id}`) }));
  await userEvent.click(button("قماش رائع 1"));
  await press(t.actions.Declined);
  await waitFor(() => expect(screen.queryByRole("button", { name: "قماش رائع 1" })).toBeNull());
  await press("إغلاق");

  // Or the bulk decision would undo the one she just made.
  const bar = within(screen.getByRole("region", { name: t.bulk }));
  expect(bar.getByRole("status")).toHaveTextContent("تقييم واحد محدد");
  await userEvent.click(bar.getByRole("button", { name: t.actions.Approved }));
  await screen.findByText("تم اعتماد تقييم واحد.");
  expect(api.writes().at(-1)?.body).toEqual({
    status: "Approved",
    reviews: [{ id: 2, version: "V2" }],
  });
});
