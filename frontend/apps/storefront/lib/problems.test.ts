import { ApiError } from "@dar-khadija/api-client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const sendBeacon = vi.fn<Navigator["sendBeacon"]>();
const stops: (() => void)[] = [];

/** Each test is a new visit. What the page listens to ends with it. */
async function open(address = "/ar/p/linen-dress?color=3") {
  window.history.replaceState(null, "", address);
  const listen = window.addEventListener.bind(window);
  vi.spyOn(window, "addEventListener").mockImplementation(
    (type: string, listener: EventListenerOrEventListenerObject) => {
      listen(type, listener);
      stops.push(() => window.removeEventListener(type, listener));
    },
  );
  vi.resetModules();
  const problems = await import("./problems");
  problems.watchProblems();
  return problems;
}

const sent = () =>
  Promise.all(
    sendBeacon.mock.calls.map(async ([address, body]) => {
      expect(address).toBe("/api/v1/problems");
      if (!(body instanceof Blob)) throw new Error("Not a Blob");
      expect(body.type).toBe("application/json");
      return JSON.parse(await body.text()) as Record<string, string | null>;
    }),
  );

const breakScript = (error: unknown) => window.dispatchEvent(new ErrorEvent("error", { error }));
const rejectPromise = (reason: unknown) =>
  window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason }));

beforeEach(() => vi.stubGlobal("navigator", { sendBeacon }));
afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  sendBeacon.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("a script that stopped is reported with its place and the page", async () => {
  await open("/ar/account/orders/DK-10023?from=x");
  breakScript(new TypeError("price is undefined"));

  const [problem] = await sent();
  expect(problem).toEqual({
    app: "Storefront",
    kind: "Script",
    message: "TypeError: price is undefined",
    stack: expect.stringContaining("problems.test") as string,
    page: "/ar/account/orders/[number]",
    release: "unknown",
  });
});

test("so are a promise nobody looked after and a page that could not be drawn", async () => {
  const { tellProblem } = await open();
  rejectPromise(ApiError.fromNetwork(new Error("offline")));
  rejectPromise("just a text");
  tellProblem("Page", new Error("No price"));

  expect(await sent()).toMatchObject([
    { kind: "Promise", message: "ApiError: NETWORK_ERROR (0)" },
    { kind: "Promise", message: "just a text", stack: null },
    { kind: "Page", message: "Error: No price" },
  ]);
});

test("the same problem counts once, and a visit has at most 5", async () => {
  await open();
  const same = new Error("again and again");
  breakScript(same);
  breakScript(same);
  expect(sendBeacon).toHaveBeenCalledTimes(1);
  for (let number = 0; number < 10; number++) breakScript(new Error(`problem ${number}`));
  expect(sendBeacon).toHaveBeenCalledTimes(5);
});

test("what is not ours, or known already, is not reported", async () => {
  const { tellProblem } = await open();
  // A script of another site, and the browser's own notice about a slow layout, come without an error.
  window.dispatchEvent(new ErrorEvent("error", { message: "Script error." }));
  // Something she installed.
  const foreign = new Error("not ours");
  foreign.stack = "Error: not ours\n    at x (chrome-extension://abc/content.js:1:2)";
  breakScript(foreign);
  // The website's server has reported it, and the browser only gets its number.
  tellProblem("Page", Object.assign(new Error("An error occurred"), { digest: "12345" }));

  expect(sendBeacon).not.toHaveBeenCalled();
});

test("a long text and a long stack are cut, so the report is always taken", async () => {
  await open();
  const long = new Error("م".repeat(5_000));
  long.stack = "م".repeat(50_000);
  breakScript(long);

  const [, body] = sendBeacon.mock.calls[0] ?? [];
  expect(body).toBeInstanceOf(Blob);
  expect((body as Blob).size).toBeLessThan(16 * 1024);
});

test("reporting never breaks anything itself", async () => {
  await open();
  sendBeacon.mockImplementation(() => {
    throw new TypeError("blocked");
  });
  expect(() => breakScript(new Error("one"))).not.toThrow();
  const strange = {
    toString() {
      throw new Error("no text");
    },
  };
  expect(() => rejectPromise(strange)).not.toThrow();
  expect(() => rejectPromise(undefined)).not.toThrow();
});
