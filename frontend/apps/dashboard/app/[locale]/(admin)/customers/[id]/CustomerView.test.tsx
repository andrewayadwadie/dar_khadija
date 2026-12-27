import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { aMessage } from "../../messages/testing";
import { aReview } from "../../reviews/testing";
import {
  aCustomer,
  anAddress,
  anOrder,
  aUse,
  fakeApi,
  ORDER_STAFF,
  problem,
  show,
  someDetails,
  words,
} from "../testing";
import { CustomerView } from "./CustomerView";

const t = words.customers;
vi.mock("next/navigation", () => ({
  usePathname: () => "/ar/customers/5",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

function open(shop: Parameters<typeof fakeApi>[0] = {}) {
  const api = fakeApi(shop);
  show(<CustomerView id={5} />, api);
  return api;
}
/** The card under this title. */
const card = async (title: string) => {
  const heading = await screen.findByRole("heading", { level: 2, name: title });
  return within(heading.closest("section") as HTMLElement);
};
const more = { name: new RegExp(`^${t.customer.more}`) };
const value = async (title: string, name: string) =>
  (await (await card(title)).findByText(name, { selector: "dt" })).nextElementSibling?.textContent;

describe("for the Owner and Managers", () => {
  it("shows her name, and how to reach her", async () => {
    open();
    expect(await screen.findByRole("heading", { level: 1, name: "سلمى فؤاد" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: words.orders.customerWhatsApp })).toHaveAttribute(
      "href",
      "https://wa.me/201001234567",
    );
    expect(screen.getByRole("link", { name: words.messages.message.call })).toHaveAttribute(
      "href",
      "tel:+201001234567",
    );
    expect(screen.getAllByText("+20 10 0123 4567")[0]).toHaveAttribute("dir", "ltr");
  });

  it("shows her figures and what she told the shop", async () => {
    open();
    await waitFor(async () =>
      expect(await value(t.customer.figures, t.customer.allOrders)).toBe("١٢"),
    );
    expect(await value(t.customer.figures, t.customer.delivered)).toBe("٨");
    expect(await value(t.customer.figures, t.customer.cancelled)).toBe("٢");
    expect(await value(t.customer.figures, t.customer.returned)).toBe("١");
    expect(await value(t.customer.figures, t.customer.totalSpent)).toContain("٩٬٤٠٠");
    expect(await value(t.customer.details, t.customer.email)).toBe("salma@example.com");
    expect(await value(t.customer.details, t.customer.gender)).toBe(t.genders.Female);
    expect(await value(t.customer.details, t.customer.dateOfBirth)).toBe("٩ مارس ١٩٩٨");
    expect(await value(t.customer.details, t.customer.language)).toBe("العربية");
  });

  it("says that she gave no email", async () => {
    open({ details: someDetails({ email: null }) });
    await waitFor(async () =>
      expect(await value(t.customer.details, t.customer.email)).toBe(t.customer.noEmail),
    );
  });

  it("shows where she lives, what she ordered, wrote, rated and saved", async () => {
    const api = open({ customer: aCustomer({ addresses: [anAddress(1, { isDefault: true })] }) });
    const addresses = await card(t.customer.addresses);
    expect(await addresses.findByText("شارع 1")).toBeInTheDocument();
    expect(addresses.getByText(t.customer.defaultAddress)).toBeInTheDocument();

    const orders = await card(t.customer.orders);
    expect(await orders.findByRole("link", { name: "DK-261220-0009" })).toHaveAttribute(
      "href",
      "/ar/orders/9",
    );
    const messages = await card(t.customer.messages);
    expect(await messages.findByText(aMessage(1).message)).toBeInTheDocument();
    expect(messages.getByText(t.customer.messagesLead)).toBeInTheDocument();
    const reviews = await card(t.customer.reviews);
    expect(await reviews.findByText(aReview(1).comment ?? "")).toBeInTheDocument();
    const coupons = await card(t.customer.coupons);
    expect(await coupons.findByText("EID25")).toHaveAttribute("dir", "ltr");
    expect(coupons.getByText("١٢٠ ج.م")).toBeInTheDocument();

    // All of them ask by her number in the database, and by nothing else about her.
    expect(api.bodies("/orders/search")).toEqual([{ customerId: 5, page: 1, pageSize: 5 }]);
    expect(api.bodies("/messages/search")).toEqual([{ customerId: 5, page: 1, pageSize: 5 }]);
    expect(api.sent.find(({ path }) => path === "/reviews")?.search).toBe(
      "?customerId=5&page=1&pageSize=5",
    );
  });

  it("says in each card that there is nothing", async () => {
    open({
      customer: aCustomer({ addresses: [] }),
      orders: [],
      messages: [],
      reviews: [],
      coupons: [],
    });
    for (const text of ["noAddresses", "noOrders", "noMessages", "noReviews", "noCoupons"] as const)
      expect(await screen.findByText(t.customer[text])).toBeInTheDocument();
    expect(screen.queryByRole("button", more)).not.toBeInTheDocument();
  });

  it("shows more of a card, and leaves the others as they are", async () => {
    const api = open({
      orders: Array.from({ length: 7 }, (_, at) => anOrder(at + 1)),
      coupons: Array.from({ length: 6 }, (_, at) => aUse(at + 1)),
    });
    const orders = await card(t.customer.orders);
    await userEvent.click(await orders.findByRole("button", more));
    await waitFor(() => expect(orders.getAllByRole("link")).toHaveLength(7));
    expect(orders.queryByRole("button", more)).not.toBeInTheDocument();
    expect(api.bodies("/orders/search")).toEqual([
      { customerId: 5, page: 1, pageSize: 5 },
      { customerId: 5, page: 2, pageSize: 5 },
    ]);
    // What she reads next begins where the new rows do.
    expect(orders.getAllByRole("link")[5]).toHaveFocus();
    const coupons = await card(t.customer.coupons);
    expect(coupons.getByRole("button", more)).toHaveAccessibleName(
      `${t.customer.more}: ${t.customer.coupons}`,
    );
  });

  it("keeps the other cards when one fails, and tries that one again", async () => {
    const api = fakeApi();
    api.refuse("/reviews", () => problem(400, "VALIDATION_FAILED"));
    show(<CustomerView id={5} />, api);
    const reviews = await card(t.customer.reviews);
    const retry = await reviews.findByRole("button", { name: words.common.retry });
    const orders = await card(t.customer.orders);
    expect(await orders.findByRole("link", { name: "DK-261220-0009" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: words.common.retry })).toHaveLength(1);
    api.refuse("/reviews");
    await userEvent.click(retry);
    expect(await reviews.findByText(aReview(1).comment ?? "")).toBeInTheDocument();
  });

  it("shows her lists together, so that no answer moves the next one", async () => {
    const api = fakeApi();
    let answer: (response: Response) => void = () => {};
    api.refuse("/orders/search", () => new Promise((resolve) => (answer = resolve)));
    show(<CustomerView id={5} />, api);
    expect(await value(t.customer.figures, t.customer.allOrders)).toBe("١٢");
    await waitFor(() => expect(api.paths()).toContain("/reviews"));
    expect(screen.queryByRole("heading", { name: t.customer.reviews })).not.toBeInTheDocument();

    answer(Response.json({ items: [anOrder(9)], page: 1, pageSize: 5, total: 1 }));
    const orders = await card(t.customer.orders);
    expect(orders.getByRole("link", { name: "DK-261220-0009" })).toBeInTheDocument();
    expect(screen.getByText(aReview(1).comment ?? "")).toBeInTheDocument();
  });

  it("opens with the reason of a block, and not before it is there", async () => {
    const api = fakeApi({ customer: aCustomer({ isBlocked: true }) });
    let answer: (response: Response) => void = () => {};
    api.refuse("/customers/5/details", () => new Promise((resolve) => (answer = resolve)));
    show(<CustomerView id={5} />, api);
    await waitFor(() => expect(api.paths()).toContain("/customers/5/details"));
    expect(screen.queryByText(t.block.isBlocked)).not.toBeInTheDocument();

    const block = { reason: "طلبات وهمية", by: "ندى", at: "2026-12-26T09:00:00Z" };
    answer(Response.json(someDetails({ block })));
    expect(await screen.findByText(t.block.isBlocked)).toBeInTheDocument();
    expect(screen.getByText("طلبات وهمية")).toBeInTheDocument();
  });

  it("shows who blocked her, when and why, as plain text", async () => {
    open({
      customer: aCustomer({ isBlocked: true }),
      details: someDetails({
        block: { reason: "طلبات وهمية\nمرتين", by: "\u202eندى", at: "2026-12-26T09:00:00Z" },
      }),
    });
    const alert = (await screen.findByText(t.block.isBlocked)).closest("[role]") as HTMLElement;
    const reason = await within(alert).findByText(/طلبات وهمية/);
    expect(reason.tagName).toBe("BDI");
    expect(within(alert).getByText("\u202eندى").tagName).toBe("BDI");
    expect(alert).toHaveTextContent("٢٦ ديسمبر");
    expect(screen.queryByText(t.block.staff)).not.toBeInTheDocument();
  });
});

describe("for order staff", () => {
  it("shows what an order needs, and asks for nothing more", async () => {
    const api = open({ permissions: ORDER_STAFF });
    expect(await screen.findByRole("link", { name: "DK-261220-0009" })).toBeInTheDocument();
    expect(await screen.findByText(aMessage(1).message)).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 2 }).map((title) => title.textContent)).toEqual([
      t.customer.orders,
      t.customer.messages,
      t.customer.addresses,
    ]);
    expect(api.paths()).toEqual(["/customers/5", "/messages/search", "/orders/search"]);
    expect(screen.queryByRole("button", { name: t.block.button })).not.toBeInTheDocument();
  });

  it("says that she is blocked, and not why", async () => {
    open({ permissions: ORDER_STAFF, customer: aCustomer({ isBlocked: true }) });
    expect(await screen.findByText(t.block.isBlocked)).toBeInTheDocument();
    expect(screen.getByText(t.block.staff)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: t.unblock.button })).not.toBeInTheDocument();
  });
});

it("says that she is gone, and asks for none of her lists", async () => {
  const api = fakeApi();
  api.refuse("/customers/5", () => problem(404, "CUSTOMER_NOT_FOUND"));
  show(<CustomerView id={5} />, api);
  expect(await screen.findByText(words.errors.CUSTOMER_NOT_FOUND)).toBeInTheDocument();
  expect(api.paths()).toEqual(["/customers/5", "/customers/5/details"]);
});

it("can be tried again as a whole", async () => {
  const api = fakeApi();
  api.refuse("/customers/5", () => problem(400, "VALIDATION_FAILED"));
  show(<CustomerView id={5} />, api);
  const retry = await screen.findByRole("button", { name: words.common.retry });
  api.refuse("/customers/5");
  await userEvent.click(retry);
  expect(await screen.findByRole("heading", { level: 1, name: "سلمى فؤاد" })).toBeInTheDocument();
});
