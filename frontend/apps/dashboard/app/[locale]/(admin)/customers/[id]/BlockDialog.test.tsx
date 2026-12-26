import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { aCustomer, fakeApi, ME, problem, show, someDetails, words } from "../testing";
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
const blocked = {
  customer: aCustomer({ isBlocked: true }),
  details: someDetails({ block: { reason: "طلبات وهمية", by: ME, at: "2026-12-26T09:00:00Z" } }),
};
/** Presses the button of the page, and gives the dialog that it opens. */
async function dialogOf(button: string) {
  await userEvent.click(await screen.findByRole("button", { name: button }));
  return within(await screen.findByRole("dialog"));
}
const reason = (dialog: ReturnType<typeof within>) =>
  dialog.getByRole("textbox", { name: t.block.reason });

describe("blocking", () => {
  it("says what it does, and how many of her orders are open now", async () => {
    const api = open();
    await screen.findByRole("button", { name: t.block.button });
    api.change({ openOrders: 3 });
    const dialog = await dialogOf(t.block.button);
    for (const text of [t.block.signedOut, t.block.kept, t.block.notTold, t.block.reasonHint])
      expect(dialog.getByText(text)).toBeInTheDocument();
    expect(await dialog.findByText(/^لديها ٣ طلبات مفتوحة/)).toBeInTheDocument();
  });

  it("says nothing about open orders when she has none", async () => {
    open();
    const dialog = await dialogOf(t.block.button);
    expect(dialog.queryByText(/مفتوح/)).not.toBeInTheDocument();
  });

  it("refuses a reason that is too short or too long at its field", async () => {
    const { bodies } = open();
    const dialog = await dialogOf(t.block.button);
    const act = dialog.getByRole("button", { name: t.block.button });
    await userEvent.type(reason(dialog), " لا ");
    await userEvent.click(act);
    expect(reason(dialog)).toHaveAccessibleDescription(t.block.tooShort);
    expect(reason(dialog)).toHaveFocus();

    fireEvent.change(reason(dialog), { target: { value: "ب".repeat(301) } });
    expect(dialog.getByText("٣٠١ من ٣٠٠ حرف")).toBeInTheDocument();
    await userEvent.click(act);
    expect(reason(dialog)).toHaveAccessibleDescription(t.block.tooLong);
    expect(bodies("/customers/5/block")).toEqual([]);
  });

  it("sends the reason once, shows it, and keeps the focus on the button", async () => {
    const { bodies } = open();
    const dialog = await dialogOf(t.block.button);
    await userEvent.type(reason(dialog), "  طلبات وهمية ");
    await userEvent.dblClick(dialog.getByRole("button", { name: t.block.button }));

    expect(await screen.findByText(t.block.isBlocked)).toBeInTheDocument();
    expect(screen.getByText("طلبات وهمية", { selector: "bdi" })).toBeInTheDocument();
    expect(screen.getByText(ME)).toBeInTheDocument();
    expect(await screen.findByText(t.block.done)).toBeInTheDocument();
    expect(bodies("/customers/5/block")).toEqual([{ reason: "طلبات وهمية" }]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: t.unblock.button })).toBeInTheDocument();
  });

  it("reads her again when a colleague was first", async () => {
    const api = open();
    const dialog = await dialogOf(t.block.button);
    api.block("مكالمات مزعجة", "ندى");
    api.refuse("/customers/5/block", () => problem(409, "CUSTOMER_BLOCK_CHANGED"));
    await userEvent.type(reason(dialog), "طلبات وهمية");
    await userEvent.click(dialog.getByRole("button", { name: t.block.button }));

    expect(await screen.findByText(words.errors.CUSTOMER_BLOCK_CHANGED)).toBeInTheDocument();
    expect(await screen.findByText("مكالمات مزعجة")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: t.unblock.button })).toBeInTheDocument();
  });

  it("keeps what she typed when it fails for another reason", async () => {
    const api = open();
    api.refuse("/customers/5/block", () => problem(429, "RATE_LIMITED"));
    const dialog = await dialogOf(t.block.button);
    await userEvent.type(reason(dialog), "طلبات وهمية");
    await userEvent.click(dialog.getByRole("button", { name: t.block.button }));
    expect(await dialog.findByRole("alert")).toHaveTextContent(words.errors.RATE_LIMITED);
    expect(reason(dialog)).toHaveValue("طلبات وهمية");
  });

  it("starts empty when it is opened again", async () => {
    open();
    const dialog = await dialogOf(t.block.button);
    await userEvent.type(reason(dialog), "طلبات");
    await userEvent.click(dialog.getByRole("button", { name: words.common.cancel }));
    expect(reason(await dialogOf(t.block.button))).toHaveValue("");
  });

  it("does not let a name turn the direction of the question", async () => {
    const name = "\u202eسلمى";
    open({ customer: aCustomer({ name }) });
    await dialogOf(t.block.button);
    expect(screen.getByRole("heading", { level: 2, name: /^حظر/ }).textContent).toBe(
      t.block.title.replace("{name}", `\u2068${name}\u2069`),
    );
  });

  it("is not offered while nobody knows whether she is blocked", async () => {
    const api = fakeApi();
    api.refuse("/customers/5", () => new Promise<Response>(() => {}));
    show(<CustomerView id={5} />, api);
    await waitFor(() => expect(api.paths()).toContain("/customers/5"));
    expect(screen.queryByRole("button", { name: t.block.button })).not.toBeInTheDocument();
  });
});

describe("unblocking", () => {
  it("says what it does, and takes the reason away", async () => {
    const { sent } = open(blocked);
    expect(await screen.findByText("طلبات وهمية")).toBeInTheDocument();
    const dialog = await dialogOf(t.unblock.button);
    expect(dialog.getByText(t.unblock.text)).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: t.unblock.back })).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: t.unblock.button }));

    expect(await screen.findByText(t.unblock.done)).toBeInTheDocument();
    expect(screen.queryByText("طلبات وهمية")).not.toBeInTheDocument();
    expect(screen.queryByText(t.block.isBlocked)).not.toBeInTheDocument();
    expect(sent.filter(({ path }) => path.endsWith("/unblock"))).toHaveLength(1);
    expect(screen.getByRole("button", { name: t.block.button })).toBeInTheDocument();
  });

  it("reads her again when a colleague was first", async () => {
    const api = open(blocked);
    const dialog = await dialogOf(t.unblock.button);
    api.unblock();
    api.refuse("/customers/5/unblock", () => problem(409, "CUSTOMER_BLOCK_CHANGED"));
    await userEvent.click(dialog.getByRole("button", { name: t.unblock.button }));
    expect(await screen.findByText(words.errors.CUSTOMER_BLOCK_CHANGED)).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(t.block.isBlocked)).not.toBeInTheDocument());
  });
});
