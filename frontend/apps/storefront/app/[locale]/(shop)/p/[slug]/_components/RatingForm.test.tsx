import type { components } from "@dar-khadija/api-client";
import { LocaleProvider } from "@dar-khadija/ui";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ar from "../../../../../../../../packages/i18n/src/messages/ar.json";
import en from "../../../../../../../../packages/i18n/src/messages/en.json";
import { fakeReview, fakeShopApi, type Refusal, refusals } from "@/lib/shop/fakeShopApi";
import { ShopProvider, useFavourite } from "@/lib/shop/ShopProvider";
import { RatingForm } from "./RatingForm";

const SEND = "PUT /products/7/my-review";
const DELETE = "DELETE /products/7/my-review";

let onClose: ReturnType<typeof vi.fn<(deleted?: boolean) => void>>;
beforeEach(() => {
  onClose = vi.fn<(deleted?: boolean) => void>();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: media.includes("reduced-motion"),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function Heart() {
  const { toggle } = useFavourite(3);
  return <button onClick={() => void toggle()}>Heart</button>;
}

function show(
  mine: Partial<components["schemas"]["MyReviewState"]> = {},
  locale: "ar" | "en" = "en",
) {
  render(
    <NextIntlClientProvider messages={{ ar, en }[locale]} locale={locale} timeZone="Africa/Cairo">
      <LocaleProvider locale={locale}>
        <ShopProvider>
          <Heart />
          <RatingForm
            locale={locale}
            productId={7}
            mine={{ review: null, name: null, ...mine }}
            onClose={onClose}
          />
        </ShopProvider>
      </LocaleProvider>
    </NextIntlClientProvider>,
  );
}

const comment = () => screen.getByRole("textbox", { name: "Your comment (optional)" });
const star = (name: string) => screen.getByRole("radio", { name });
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
const sent = (api: ReturnType<typeof fakeShopApi>) =>
  api.calls.filter(({ method, path }) => `${method} ${path}` === SEND).map(({ body }) => body);

it("sends the stars and the comment, then thanks her and takes the focus", async () => {
  const api = fakeShopApi();
  show();
  await userEvent.click(star("4 stars"));
  await userEvent.type(comment(), "Lovely fabric{Enter}and a good fit");
  await press("Send rating");
  const thanks = await screen.findByText("Thanks for your rating");
  expect(sent(api)).toEqual([{ rating: 4, comment: "Lovely fabric\nand a good fit" }]);
  expect(document.activeElement).toContainElement(thanks);
  expect(
    screen.getByText("Your stars count now. Your comment appears once we have checked it."),
  ).toBeVisible();
  expect(screen.getByRole("img", { name: "4 out of 5" })).toBeVisible();
  expect(screen.getByText("Under review")).toBeVisible();
  // The figures of the page do not wait for three ratings here: the product has five.
  expect(screen.queryByText(/from 3 ratings on/)).toBeNull();
});

it("sends stars alone, and says when the product's stars will show", async () => {
  const api = fakeShopApi({ ratings: 2 });
  show();
  await userEvent.click(star("5 stars"));
  await press("Send rating");
  expect(await screen.findByText(/Your stars count now\./)).toBeVisible();
  expect(screen.getByText(/The product’s stars show from 3 ratings on\./)).toBeVisible();
  expect(screen.queryByText("Under review")).toBeNull();
  expect(sent(api)).toEqual([{ rating: 5, comment: null }]);
});

it("does not send without stars, and leads her to them", async () => {
  const api = fakeShopApi();
  show();
  await userEvent.type(comment(), "Nice");
  await press("Send rating");
  expect(screen.getByRole("radiogroup")).toHaveAccessibleDescription(
    "Choose a number of stars first.",
  );
  expect(star("1 star")).toHaveFocus();
  expect(sent(api)).toEqual([]);
  await userEvent.click(star("3 stars"));
  expect(screen.queryByText("Choose a number of stars first.")).toBeNull();
  expect(comment()).toHaveValue("Nice");
});

it("counts the characters, aloud only near the end", async () => {
  fakeShopApi();
  show();
  expect(screen.getByText("0 of 1,000 characters")).toHaveAttribute("aria-live", "off");
  fireEvent.change(comment(), { target: { value: "a".repeat(900) } });
  expect(screen.getByText("900 of 1,000 characters")).toHaveAttribute("aria-live", "polite");
});

it("refuses a comment that is too long before it is sent, and keeps it", async () => {
  const api = fakeShopApi();
  show();
  await userEvent.click(star("2 stars"));
  fireEvent.change(comment(), { target: { value: "a".repeat(1001) } });
  await press("Send rating");
  expect(comment()).toHaveAccessibleDescription(/longer than 1,000 characters/);
  expect(comment()).toHaveFocus();
  expect(comment()).toHaveValue("a".repeat(1001));
  expect(sent(api)).toEqual([]);
});

it("takes out a tab that came with a pasted text, which the server would refuse", async () => {
  const api = fakeShopApi();
  show();
  await userEvent.click(star("5 stars"));
  fireEvent.change(comment(), { target: { value: "Size:\tM\nGood" } });
  await press("Send rating");
  await screen.findByText("Thanks for your rating");
  expect(sent(api)).toEqual([{ rating: 5, comment: "Size: M\nGood" }]);
});

it("shows a refused link at the comment and keeps what she typed", async () => {
  const api = fakeShopApi();
  api.refuse(SEND, { status: 400, code: "REVIEW_COMMENT_HAS_LINK" });
  show();
  await userEvent.click(star("4 stars"));
  await userEvent.type(comment(), "See example.com");
  await press("Send rating");
  await waitFor(() =>
    expect(comment()).toHaveAccessibleDescription(/Links and email addresses can’t be published/),
  );
  expect(comment()).toHaveFocus();
  expect(comment()).toHaveValue("See example.com");
  expect(star("4 stars")).toBeChecked();
});

const wait = (retryAfterSeconds: number) => ({ ...refusals.tooMany, retryAfterSeconds });
it.each<[string, Refusal, string]>([
  ["a minute", wait(30), "Try again in 1 minute."],
  ["minutes", wait(1501), "Try again in 26 minutes."],
  ["almost an hour", wait(3590), "Try again in 1 hour."],
  ["hours", wait(7300), "Try again in 3 hours."],
  ["a product that is gone", refusals.gone, "This product is no longer in the shop"],
  ["no connection", "offline", "We couldn’t send your rating."],
  ["a server that is down", refusals.down, "We couldn’t send your rating."],
])("explains a refusal above the buttons and keeps the form: %s", async (_, refusal, text) => {
  const api = fakeShopApi();
  api.refuse(SEND, refusal);
  show();
  await userEvent.click(star("4 stars"));
  await userEvent.type(comment(), "Nice");
  await press("Send rating");
  expect(await screen.findByRole("alert")).toHaveTextContent(text);
  expect(comment()).toHaveValue("Nice");
  expect(star("4 stars")).toBeChecked();
  await press("Send rating");
  expect(await screen.findByText("Thanks for your rating")).toBeVisible();
});

it.each([
  [120, "بعد دقيقتين."],
  [240, "بعد ٤ دقائق."],
  [7200, "بعد ساعتين."],
])("says the waiting time in Arabic: %i seconds", async (seconds, text) => {
  const api = fakeShopApi();
  api.refuse(SEND, wait(seconds));
  show({}, "ar");
  await userEvent.click(star("٤ نجوم"));
  await press("إرسال التقييم");
  expect(await screen.findByRole("alert")).toHaveTextContent(text);
});

it("sends nothing while her browser blocks cookies", async () => {
  const api = fakeShopApi();
  vi.spyOn(navigator, "cookieEnabled", "get").mockReturnValue(false);
  show();
  await userEvent.click(star("4 stars"));
  await press("Send rating");
  expect(await screen.findByRole("alert")).toHaveTextContent("Rating needs cookies");
  expect(sent(api)).toEqual([]);
});

it("names her as the comment will be signed", () => {
  fakeShopApi();
  show({ name: "سارة م." });
  const line = screen.getByText(/Your comment appears as/);
  expect(line).toHaveTextContent("Your comment appears as سارة م. in “What our customers say”");
  expect(within(line).getByText("سارة م.").tagName).toBe("BDI");
});

it("gives a guest without a number an example", () => {
  fakeShopApi();
  show({}, "ar");
  expect(screen.getByText(/يظهر تعليقكِ باسم مثل «عميلة ٠٠٤٢»/)).toBeVisible();
});

it("shows what she sent before, and changes it", async () => {
  const api = fakeShopApi({ review: fakeReview(), name: "عميلة ٠٠٤٢" });
  show({ review: fakeReview({ comment: "Good\nfabric" }), name: "عميلة ٠٠٤٢" });
  expect(screen.getByRole("img", { name: "4 out of 5" })).toBeVisible();
  expect(screen.getByText(/Good\s+fabric/)).toHaveAttribute("dir", "auto");
  expect(screen.getByText("Under review")).toBeVisible();
  await press("Change your rating");
  expect(star("4 stars")).toBeChecked();
  expect(star("4 stars")).toHaveFocus();
  expect(comment()).toHaveValue("Good\nfabric");
  await userEvent.click(star("2 stars"));
  await userEvent.clear(comment());
  await press("Save change");
  expect(await screen.findByText("Thanks for your rating")).toBeVisible();
  expect(sent(api)).toEqual([{ rating: 2, comment: null }]);
  expect(screen.getByRole("img", { name: "2 out of 5" })).toBeVisible();
});

it("goes back to what she sent when she cancels a change", async () => {
  fakeShopApi();
  show({ review: fakeReview() });
  await press("Change your rating");
  await userEvent.click(star("1 star"));
  await press("Cancel");
  expect(screen.getByRole("img", { name: "4 out of 5" })).toBeVisible();
  expect(onClose).not.toHaveBeenCalled();
});

it("closes when she cancels her first rating", async () => {
  fakeShopApi();
  show();
  await press("Cancel");
  expect(onClose).toHaveBeenCalledOnce();
});

it("does not say that declined stars count", async () => {
  const declined = fakeReview({ status: "NOT_PUBLISHED" });
  fakeShopApi({ review: declined });
  show({ review: declined });
  expect(screen.getByText("Not published")).toBeVisible();
  await press("Change your rating");
  await userEvent.click(star("5 stars"));
  await press("Save change");
  expect(await screen.findByText("Thanks for your rating")).toBeVisible();
  expect(screen.getByText("Not published")).toBeVisible();
  expect(screen.queryByText(/count now/)).toBeNull();
});

it("asks before it deletes, and stays when that fails", async () => {
  const api = fakeShopApi({ review: fakeReview() });
  api.refuse(DELETE, "offline");
  show({ review: fakeReview() });
  await press("Delete review");
  const dialog = within(screen.getByRole("dialog", { name: "Delete review" }));
  expect(api.log()).not.toContain(DELETE);
  await userEvent.click(dialog.getByRole("button", { name: "Delete review" }));
  expect(await dialog.findByRole("alert")).toHaveTextContent("We couldn’t delete the review");
  expect(onClose).not.toHaveBeenCalled();
  await userEvent.click(dialog.getByRole("button", { name: "Delete review" }));
  await waitFor(() => expect(onClose).toHaveBeenCalledExactlyOnceWith(true));
});

it("waits for the heart she pressed before, so one visitor stays one guest", async () => {
  const api = fakeShopApi();
  const release = api.hold("PUT /favorites/3");
  show();
  await press("Heart");
  await userEvent.click(star("5 stars"));
  await press("Send rating");
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(sent(api)).toEqual([]);
  expect(screen.getByRole("button", { name: "Send rating" })).toHaveAttribute("aria-busy", "true");
  release();
  expect(await screen.findByText("Thanks for your rating")).toBeVisible();
  expect(api.log().indexOf("PUT /favorites/3")).toBeLessThan(api.log().indexOf(SEND));
});

it("sends one review for two quick presses", async () => {
  const api = fakeShopApi();
  const release = api.hold(SEND);
  show();
  await userEvent.click(star("5 stars"));
  await press("Send rating");
  fireEvent.submit(comment().closest("form") as HTMLFormElement);
  release();
  await screen.findByText("Thanks for your rating");
  expect(sent(api)).toHaveLength(1);
});
