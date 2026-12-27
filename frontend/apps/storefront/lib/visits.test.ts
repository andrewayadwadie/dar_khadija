import { afterEach, beforeEach, expect, test, vi } from "vitest";

const WEBSITE = "3f0c1f5e-5a0e-4b8e-9a53-0d6f3f0a7c11";

const sendBeacon = vi.fn<Navigator["sendBeacon"]>();

/** Each test comes to the shop anew: what was already counted is remembered for the visit. */
async function open(address: string, { referrer = "" } = {}) {
  window.history.replaceState(null, "", address);
  vi.spyOn(document, "referrer", "get").mockReturnValue(referrer);
  vi.resetModules();
  return import("./visits");
}

async function sent() {
  return Promise.all(
    sendBeacon.mock.calls.map(async ([address, body]) => {
      expect(address).toBe("/visits");
      if (!(body instanceof Blob)) throw new Error("Not a Blob");
      expect(body.type).toBe("application/json");
      return JSON.parse(await body.text()) as { type: string; payload: Record<string, unknown> };
    }),
  );
}
const payloads = async () => (await sent()).map(({ payload }) => payload);

beforeEach(() => {
  document.documentElement.dataset.visits = WEBSITE;
  vi.stubGlobal("navigator", { language: "ar-EG", sendBeacon });
  vi.stubGlobal("screen", { width: 390, height: 844 });
});
afterEach(() => {
  delete document.documentElement.dataset.visits;
  sendBeacon.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("a page view says which page, and nothing about her", async () => {
  const { countView } = await open("/ar/c/dresses");
  countView("/ar/c/dresses");

  expect(await sent()).toEqual([
    {
      type: "event",
      payload: {
        website: WEBSITE,
        hostname: "localhost",
        language: "ar-EG",
        screen: "390x844",
        url: "/ar/c/dresses",
      },
    },
  ]);
});

test.each([
  ["/ar/account/orders/DK-10023", "/ar/account/orders/[number]"],
  ["/en/checkout/success/DK-10023", "/en/checkout/success/[number]"],
  ["/ar/account/orders", "/ar/account/orders"],
  ["/ar/p/linen-dress", "/ar/p/linen-dress"],
])("%s is counted as %s", async (path, url) => {
  const { countView } = await open(path);
  countView(path);
  expect(await payloads()).toMatchObject([{ url }]);
});

test("an event has a name, the page without its query, and no data", async () => {
  const { countEvent } = await open("/ar/search?q=%D8%B3%D8%A7%D8%B1%D8%A9&color=3#top");
  countEvent("search");

  const [body] = await sent();
  expect(body?.payload).toMatchObject({ url: "/ar/search", name: "search" });
  expect(Object.keys(body?.payload ?? {}).sort()).toEqual([
    "hostname",
    "language",
    "name",
    "screen",
    "url",
    "website",
  ]);
});

test("an order number is not in an event either", async () => {
  const { countEvent } = await open("/ar/checkout/success/DK-10023?from=x");
  countEvent("order_placed");
  expect(JSON.stringify(await sent())).not.toContain("10023");
});

test("only the host of the other site is named, and only when she arrives", async () => {
  const { countView } = await open("/ar", {
    referrer: "https://www.google.com/search?q=%D8%B3%D8%A7%D8%B1%D8%A9",
  });
  countView("/ar");
  countView("/ar/new");

  const [first, second] = await payloads();
  expect(first).toHaveProperty("referrer", "https://www.google.com");
  expect(second).not.toHaveProperty("referrer");
});

test("our own pages and an address without a host are no referrer", async () => {
  for (const referrer of [`${window.location.origin}/ar/account/orders/DK-10023`, "about:blank"]) {
    const { countView } = await open("/ar", { referrer });
    countView("/ar");
  }
  const all = await payloads();
  expect(all).toHaveLength(2);
  for (const payload of all) expect(payload).not.toHaveProperty("referrer");
});

test("nothing is sent without the id of the website", async () => {
  const { countView, countEvent } = await open("/ar");
  delete document.documentElement.dataset.visits;
  countView("/ar");
  document.documentElement.dataset.visits = "";
  countEvent("add_to_bag");
  expect(sendBeacon).not.toHaveBeenCalled();
});

test("a browser that refuses changes nothing", async () => {
  const { countView, countEvent } = await open("/ar");

  sendBeacon.mockReturnValue(false);
  expect(countView("/ar")).toBeUndefined();
  sendBeacon.mockImplementation(() => {
    throw new TypeError("blocked");
  });
  expect(() => countEvent("add_to_bag")).not.toThrow();
  vi.stubGlobal("navigator", { language: "ar-EG" });
  expect(() => countEvent("add_to_bag")).not.toThrow();
});
