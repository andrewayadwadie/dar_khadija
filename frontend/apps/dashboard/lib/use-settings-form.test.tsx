import { ApiError } from "@dar-khadija/api-client";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import messages from "../../../packages/i18n/src/messages/en.json";
import { mergeFields, mergeRows, useSettingsForm } from "./use-settings-form";

interface Saved {
  version: number;
  email: string;
  address: string;
}

const first: Saved = { version: 1, email: "old@example.com", address: "Old street" };
const save = vi.fn<(values: Omit<Saved, "version">, version: number) => Promise<Saved>>();
const publish = vi.fn<(version: number) => Promise<Saved>>();
const onSaved = vi.fn<(saved: Saved, done: boolean) => void>();
const loadLatest = vi.fn<() => Promise<Saved>>();

const problem = (code: string, errors?: Record<string, string[]>) =>
  new ApiError({ title: code, status: 409, code, traceId: "", errors });

function Example({ saved }: { saved: Saved }) {
  const tab = useSettingsForm({
    saved,
    versionOf: ({ version }) => version,
    toValues: ({ email, address }) => ({ email, address }),
    resolver: (values) => ({ values, errors: {} }),
    save,
    loadLatest,
    merge: mergeFields,
    onSaved,
  });
  return (
    <form onSubmit={tab.submit}>
      <input aria-label="Email" {...tab.form.register("email")} />
      <input aria-label="Address" {...tab.form.register("address")} />
      <p>{tab.form.formState.errors.email?.message}</p>
      <output>{tab.isDirty ? "unsaved" : "saved"}</output>
      {tab.error ? <p>failed</p> : null}
      {tab.conflict && <p>conflict with version {tab.conflict.version}</p>}
      <button>Save</button>
      <button type="button" onClick={() => tab.submitThen(publish)}>
        Publish
      </button>
      <button type="button" onClick={tab.applyMine}>
        Apply mine
      </button>
      <button type="button" onClick={tab.takeLatest}>
        Take latest
      </button>
      <button type="button" onClick={tab.discard}>
        Discard
      </button>
      <button
        type="button"
        onClick={() =>
          tab.rebase({ version: 5, email: "server@example.com", address: "Old street" })
        }
      >
        Rebase
      </button>
      <a href="#elsewhere">Same page</a>
      <a href="/ar/orders">Orders</a>
    </form>
  );
}

const page = (saved: Saved) => (
  <NextIntlClientProvider locale="en" messages={messages}>
    <Example saved={saved} />
  </NextIntlClientProvider>
);
const email = () => screen.getByLabelText("Email");
const address = () => screen.getByLabelText("Address");
const state = () => screen.getByRole("status");
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));

async function retype(field: HTMLElement, text: string) {
  await userEvent.clear(field);
  await userEvent.type(field, text);
}

/** Whether the browser would ask before the page closes. */
const closingAsks = () => !fireEvent(window, new Event("beforeunload", { cancelable: true }));

beforeEach(() => {
  save.mockReset();
  publish.mockReset();
  onSaved.mockReset();
  loadLatest.mockReset();
});
afterEach(() => vi.restoreAllMocks());

describe("unsaved changes", () => {
  // jsdom cannot open pages, and complains when it is asked to.
  const stay = (event: Event) => event.preventDefault();
  beforeEach(() => window.addEventListener("click", stay));
  afterEach(() => window.removeEventListener("click", stay));

  it("asks before the page closes, only while something is unsaved", async () => {
    render(page(first));
    expect(closingAsks()).toBe(false);

    await retype(email(), "new@example.com");
    expect(closingAsks()).toBe(true);

    await press("Discard");
    expect(email()).toHaveValue("old@example.com");
    expect(closingAsks()).toBe(false);
  });

  it("asks before another page opens, and stays when she says no", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const onLink = vi.fn();
    render(page(first));
    screen.getByRole("link", { name: "Orders" }).addEventListener("click", onLink);

    await userEvent.click(screen.getByRole("link", { name: "Orders" }));
    expect(confirm, "nothing to lose").not.toHaveBeenCalled();
    expect(onLink).toHaveBeenCalledTimes(1);

    await retype(email(), "new@example.com");
    await userEvent.click(screen.getByRole("link", { name: "Orders" }));
    expect(confirm).toHaveBeenCalledWith(messages.dashboard.store.leave);
    expect(onLink).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole("link", { name: "Same page" }));
    expect(confirm).toHaveBeenCalledTimes(1);

    confirm.mockReturnValue(true);
    await userEvent.click(screen.getByRole("link", { name: "Orders" }));
    expect(onLink).toHaveBeenCalledTimes(2);
  });
});

describe("saving", () => {
  it("sends the version that was open and starts again from the answer", async () => {
    save.mockResolvedValue({ version: 2, email: "new@example.com", address: "Old street" });
    render(page(first));
    await retype(email(), "new@example.com ");
    await press("Save");

    expect(save).toHaveBeenCalledWith({ email: "new@example.com ", address: "Old street" }, 1);
    await waitFor(() => expect(state()).toHaveTextContent(/^saved$/));
    expect(email()).toHaveValue("new@example.com");

    await retype(address(), "New street");
    await press("Save");
    expect(save).toHaveBeenLastCalledWith(expect.anything(), 2);
  });

  it("puts the API's refusal at its field", async () => {
    save.mockRejectedValue(problem("VALIDATION_FAILED", { email: ["Not valid."] }));
    render(page(first));
    await retype(email(), "strange");
    await press("Save");

    expect(await screen.findByText(messages.dashboard.store.invalid)).toBeVisible();
    expect(email()).toHaveValue("strange");
  });

  it("keeps what she typed when the call fails", async () => {
    save.mockRejectedValue(problem("NETWORK_ERROR"));
    render(page(first));
    await retype(email(), "new@example.com");
    await press("Save");

    expect(await screen.findByText("failed")).toBeVisible();
    expect(email()).toHaveValue("new@example.com");
  });
});

describe("someone else saved in between", () => {
  const latest: Saved = { version: 5, email: "other@example.com", address: "Other street" };

  async function runIntoIt() {
    save.mockRejectedValueOnce(problem("CONCURRENCY_CONFLICT"));
    loadLatest.mockResolvedValue(latest);
    const view = render(page(first));
    await retype(email(), "mine@example.com");
    await press("Save");
    expect(await screen.findByText("conflict with version 5")).toBeVisible();
    return view;
  }

  it("keeps what she typed, also when the page hears of the newest copy", async () => {
    const { rerender } = await runIntoIt();
    rerender(page(latest));

    expect(email()).toHaveValue("mine@example.com");
    expect(state()).toHaveTextContent("unsaved");
  });

  it("puts her changes on the newest copy, and saves them under its version", async () => {
    await runIntoIt();
    await press("Apply mine");

    expect(email()).toHaveValue("mine@example.com");
    expect(address()).toHaveValue("Other street");
    expect(state()).toHaveTextContent("unsaved");
    expect(screen.queryByText(/^conflict/)).not.toBeInTheDocument();
    expect(save, "not saved by itself").toHaveBeenCalledTimes(1);

    save.mockResolvedValue({ ...latest, version: 6, email: "mine@example.com" });
    await press("Save");
    expect(save).toHaveBeenLastCalledWith(
      { email: "mine@example.com", address: "Other street" },
      5,
    );
  });

  it("loads the newest copy when she gives hers up", async () => {
    await runIntoIt();
    await press("Take latest");

    expect(email()).toHaveValue("other@example.com");
    expect(state()).toHaveTextContent(/^saved$/);
  });
});

describe("something the server saved already", () => {
  it("moves to that copy and keeps what she typed, still unsaved", async () => {
    render(page(first));
    await retype(address(), "New street");

    await press("Rebase");

    expect(email()).toHaveValue("server@example.com");
    expect(address()).toHaveValue("New street");
    expect(state()).toHaveTextContent("unsaved");
    save.mockResolvedValue({ version: 6, email: "server@example.com", address: "New street" });
    await press("Save");
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.lastCall).toEqual([{ email: "server@example.com", address: "New street" }, 5]);
  });

  it("is not a change when she had typed nothing", async () => {
    render(page(first));

    await press("Rebase");

    expect(email()).toHaveValue("server@example.com");
    expect(state()).toHaveTextContent("saved");
  });
});

it("follows a newer copy from the server while nothing is typed", async () => {
  const { rerender } = render(page(first));
  rerender(page({ version: 2, email: "second@example.com", address: "Old street" }));

  await waitFor(() => expect(email()).toHaveValue("second@example.com"));
});

describe("mergeRows", () => {
  const row = (id: number, text = `row ${id}`) => ({ id, text });
  const merge = (base: object[], mine: object[], latest: object[]) =>
    mergeRows(base as never, mine as never, latest as never, () => -99);
  const [a, b, c] = [row(1), row(2), row(3)];

  it.each([
    [
      "an edit of each",
      [a, b],
      [row(1, "mine"), b],
      [a, row(2, "theirs")],
      [row(1, "mine"), row(2, "theirs")],
    ],
    ["a new row of each", [a], [a, row(-1)], [a, row(7)], [a, row(7), row(-1)]],
    ["a deletion of each", [a, b, c], [b, c], [a, c], [c]],
    ["her edit of a row that was deleted", [a, b], [a, row(2, "mine")], [a], [a, row(-99, "mine")]],
    [
      "her order, with their new row last",
      [a, b, c],
      [c, a, b],
      [a, b, c, row(7)],
      [c, a, b, row(7)],
    ],
    [
      "their order, when she moved nothing",
      [a, b],
      [a, row(2, "mine")],
      [b, a],
      [row(2, "mine"), a],
    ],
  ])("keeps %s", (_name, base, mine, latest, expected) => {
    expect(merge(base, mine, latest)).toEqual(expected);
  });
});

describe("saving and then something more", () => {
  const saved2 = { version: 2, email: "new@example.com", address: "Old street" };
  const saved3 = { ...saved2, version: 3 };

  it("saves what she changed first, and goes on with the new version", async () => {
    save.mockResolvedValue(saved2);
    publish.mockResolvedValue(saved3);
    render(page(first));
    await retype(email(), "new@example.com");
    await press("Publish");

    expect(save).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledWith(2);
    expect(onSaved.mock.calls).toEqual([[saved3, true]]);
    await waitFor(() => expect(state()).toHaveTextContent(/^saved$/));
  });

  it("saves nothing when nothing has changed", async () => {
    publish.mockResolvedValue({ ...first, version: 2 });
    render(page(first));
    await press("Publish");

    expect(save).not.toHaveBeenCalled();
    expect(publish).toHaveBeenCalledWith(1);
  });

  it("keeps what is saved when the second step fails", async () => {
    save.mockResolvedValue(saved2);
    publish.mockRejectedValue(problem("SOMETHING_ELSE"));
    render(page(first));
    await retype(email(), "new@example.com");
    await press("Publish");

    expect(await screen.findByText("failed")).toBeVisible();
    expect(onSaved.mock.calls).toEqual([[saved2, false]]);
    expect(state()).toHaveTextContent(/^saved$/);

    publish.mockResolvedValue(saved3);
    await press("Publish");
    expect(publish).toHaveBeenLastCalledWith(2);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("stops at a conflict and keeps what she typed", async () => {
    save.mockRejectedValue(problem("CONCURRENCY_CONFLICT"));
    loadLatest.mockResolvedValue({ ...first, version: 5 });
    render(page(first));
    await retype(email(), "new@example.com");
    await press("Publish");

    expect(await screen.findByText("conflict with version 5")).toBeVisible();
    expect(publish).not.toHaveBeenCalled();
    expect(email()).toHaveValue("new@example.com");
  });
});
