import { act, render, screen } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fakeTurnstile } from "./fakeTurnstile";
import { NotTicked, useHumanCheck } from "./useHumanCheck";

type Check = Pick<ReturnType<typeof useHumanCheck>, "start" | "readToken" | "reset">;

let cloudflare: ReturnType<typeof fakeTurnstile>;
let check: Check;
let width: number;

beforeEach(() => {
  vi.useFakeTimers();
  cloudflare = fakeTurnstile();
  width = 320;
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => width);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("data-theme");
});

function Form({ siteKey, hasForm }: { siteKey: string | null; hasForm: boolean }) {
  const { place, hasBox, ...rest } = useHumanCheck(siteKey, "ar");
  useLayoutEffect(() => {
    check = rest;
  });
  return (
    <>
      {hasForm && <div ref={place} data-testid="place" />}
      {hasBox && <p>Tick the box</p>}
    </>
  );
}
function show(siteKey: string | null = "site-key") {
  const { rerender, unmount } = render(<Form siteKey={siteKey} hasForm />);
  return {
    unmount,
    showForm: (hasForm: boolean) => rerender(<Form siteKey={siteKey} hasForm={hasForm} />),
  };
}

/** She pressed "send": what comes out, once it does. */
function read() {
  const outcome: { token?: string | null; error?: unknown } = {};
  void act(() => {
    check.readToken().then(
      (token) => (outcome.token = token),
      (error: unknown) => (outcome.error = error),
    );
  });
  return outcome;
}
const pass = (seconds: number) => act(() => vi.advanceTimersByTimeAsync(seconds * 1000));
async function ready() {
  act(() => check.start());
  await cloudflare.load();
}

it("asks Cloudflare for nothing before she starts, and then only once", async () => {
  show();
  expect(cloudflare.scripts()).toHaveLength(0);
  act(() => check.start());
  act(() => check.start());
  expect(cloudflare.scripts()).toHaveLength(1);
  // Cloudflare changes it now and then, so it is always read from its own address.
  expect(cloudflare.scripts()[0]).toHaveAttribute(
    "src",
    "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit",
  );
  await cloudflare.load();
  act(() => check.start());
  expect(cloudflare.render).toHaveBeenCalledOnce();
});

it("draws one widget that shows only when she has to do something", async () => {
  document.documentElement.setAttribute("data-theme", "dark");
  show();
  await ready();
  expect(cloudflare.render).toHaveBeenCalledWith(
    screen.getByTestId("place"),
    expect.objectContaining({
      sitekey: "site-key",
      action: "contact",
      appearance: "interaction-only",
      size: "flexible",
      language: "ar",
      theme: "dark",
      "response-field": false,
    }),
  );
});

it("takes the small box where the wide one has no room", async () => {
  width = 299;
  show();
  await ready();
  expect(cloudflare.render.mock.calls[0]?.[1].size).toBe("compact");
});

it("gives a token that is there at once", async () => {
  show();
  await ready();
  await cloudflare.tell("callback", "token-1");
  const outcome = read();
  await pass(0);
  expect(outcome).toEqual({ token: "token-1" });
});

it("waits for a token that is on its way, also when she sends before the script has come", async () => {
  show();
  const outcome = read();
  expect(cloudflare.scripts()).toHaveLength(1);
  await pass(3);
  await cloudflare.load();
  await pass(4);
  expect(outcome).toEqual({});
  await cloudflare.tell("callback", "token-1");
  expect(outcome).toEqual({ token: "token-1" });
});

it("waits for 8 seconds and no longer", async () => {
  show();
  await ready();
  const outcome = read();
  await pass(7.9);
  expect(outcome).toEqual({});
  await pass(0.2);
  expect(outcome).toEqual({ token: null });
});

it.each([
  ["is blocked", () => cloudflare.block()],
  ["is replaced by an empty one", () => cloudflare.loadNothing()],
])("goes on without a token when the script %s", async (_, happen) => {
  show();
  act(() => check.start());
  await happen();
  // The other fields get the focus too, and ask for nothing.
  act(() => check.start());
  expect(cloudflare.scripts()).toHaveLength(0);

  // It may have been the connection, so sending tries once more.
  const outcome = read();
  expect(cloudflare.scripts()).toHaveLength(1);
  await happen();
  expect(outcome).toEqual({ token: null });
});

it.each(["error-callback", "unsupported-callback"] as const)(
  "goes on without a token after %s, whether she waits already or not",
  async (event) => {
    show();
    await ready();
    const outcome = read();
    await cloudflare.tell(event, "600010");
    expect(outcome).toEqual({ token: null });

    const later = read();
    await pass(0);
    expect(later).toEqual({ token: null });

    // The widget tries again by itself.
    await cloudflare.tell("callback", "token-2");
    const last = read();
    await pass(0);
    expect(last).toEqual({ token: "token-2" });
  },
);

it("waits as long as it takes while a box is to be ticked", async () => {
  show();
  await ready();
  const outcome = read();
  await pass(7);
  expect(screen.queryByText("Tick the box")).toBeNull();
  await cloudflare.tell("before-interactive-callback");
  expect(screen.getByText("Tick the box")).toBeVisible();
  await pass(100);
  expect(outcome).toEqual({});

  // She ticked it, and now it is up to Cloudflare again.
  await cloudflare.tell("after-interactive-callback");
  expect(screen.queryByText("Tick the box")).toBeNull();
  await pass(7);
  expect(outcome).toEqual({});
  await cloudflare.tell("callback", "token-1");
  expect(outcome).toEqual({ token: "token-1" });
});

it("does not wait for ever for Cloudflare after the tick", async () => {
  show();
  await ready();
  const outcome = read();
  await cloudflare.tell("before-interactive-callback");
  await cloudflare.tell("after-interactive-callback");
  await pass(8.1);
  expect(outcome).toEqual({ token: null });
});

it.each([
  ["timeout-callback", ""],
  ["error-callback", "110620"],
] as const)(
  "says when she did not tick the box, and can wait for her again: %s",
  async (event, code) => {
    show();
    await ready();
    const outcome = read();
    await cloudflare.tell("before-interactive-callback");
    await cloudflare.tell(event, code);
    expect(outcome.error).toBeInstanceOf(NotTicked);
    expect(screen.queryByText("Tick the box")).toBeNull();

    const again = read();
    await cloudflare.tell("before-interactive-callback");
    await cloudflare.tell("callback", "token-1");
    expect(again).toEqual({ token: "token-1" });
  },
);

it("never uses a token twice, nor one that is too old", async () => {
  show();
  await ready();
  await cloudflare.tell("callback", "token-1");
  act(() => check.reset());
  expect(cloudflare.reset).toHaveBeenCalledExactlyOnceWith("widget-1");
  const outcome = read();
  await pass(1);
  expect(outcome).toEqual({});
  await cloudflare.tell("callback", "token-2");
  expect(outcome).toEqual({ token: "token-2" });

  await cloudflare.tell("expired-callback");
  const later = read();
  await pass(1);
  expect(later).toEqual({});
  await cloudflare.tell("callback", "token-3");
  expect(later).toEqual({ token: "token-3" });
});

it("takes the widget away with the form and draws another for the next one", async () => {
  const { showForm, unmount } = show();
  await ready();
  await cloudflare.tell("callback", "token-1");
  showForm(false);
  expect(cloudflare.remove).toHaveBeenCalledExactlyOnceWith("widget-1");

  showForm(true);
  act(() => check.start());
  await pass(0);
  expect(cloudflare.render).toHaveBeenCalledTimes(2);
  expect(cloudflare.scripts()).toHaveLength(1);
  const outcome = read();
  await pass(1);
  expect(outcome).toEqual({});

  unmount();
  await pass(60);
  expect(cloudflare.remove).toHaveBeenCalledTimes(2);
  // She left before it was sent.
  expect(outcome).toEqual({});
});

it("draws nothing for a form that is gone before the script comes", async () => {
  const { showForm } = show();
  act(() => check.start());
  showForm(false);
  await cloudflare.load();
  expect(cloudflare.render).not.toHaveBeenCalled();
});

it("checks nothing without a site key", async () => {
  show(null);
  act(() => check.start());
  const outcome = read();
  await pass(0);
  expect(outcome).toEqual({ token: null });
  expect(cloudflare.scripts()).toHaveLength(0);
});
