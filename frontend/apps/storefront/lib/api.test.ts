// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const settings = {
  brandName: "دار خديجة",
  whatsApp: "+201012345678",
  phones: [],
  address: "القاهرة",
  mapUrl: null,
  workingHours: null,
  socialLinks: [],
};

const network = vi.fn<(request: Request, options: RequestInit) => Promise<Response>>();

function firstCall() {
  const call = network.mock.calls[0];
  if (!call) throw new Error("The API was never asked.");
  return call;
}

/** A new copy each time, because the module remembers the last good answer. */
async function open() {
  vi.resetModules();
  return import("./api");
}

beforeEach(() => {
  vi.stubGlobal("fetch", network);
  vi.stubEnv("API_URL", "https://api.test");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  network.mockReset();
});

it("asks in the page's language and keeps the answer for a minute, under its tag", async () => {
  network.mockImplementation(async () => Response.json(settings));
  const { getPublicSettings } = await open();

  expect(await getPublicSettings("ar")).toEqual(settings);

  const [request, options] = firstCall();
  expect(request.url).toBe("https://api.test/api/v1/settings/public?lang=ar");
  expect(options).toMatchObject({ next: { tags: ["settings"], revalidate: 60 } });
});

it("gives empty settings when there is no API, as when CI builds", async () => {
  vi.stubEnv("API_URL", "");
  network.mockRejectedValue(new TypeError("fetch failed"));
  const { getPublicSettings } = await open();

  expect(await getPublicSettings("en")).toEqual({
    brandName: "Dar Khadija",
    whatsApp: null,
    phones: [],
    address: null,
    mapUrl: null,
    workingHours: null,
    socialLinks: [],
  });
});

it.each([
  ["cannot be reached", () => Promise.reject(new TypeError("fetch failed"))],
  [
    "answers with an error",
    async () => Response.json({ code: "SERVICE_UNAVAILABLE" }, { status: 503 }),
  ],
  ["answers with a page", async () => new Response("<html>", { status: 200 })],
])("keeps the last good copy when the API %s", async (_name, failure) => {
  network.mockImplementationOnce(async () => Response.json(settings));
  const { getPublicSettings } = await open();
  await getPublicSettings("ar");
  network.mockImplementation(failure);

  expect(await getPublicSettings("ar")).toEqual(settings);
  expect((await getPublicSettings("en")).whatsApp, "never the other language's copy").toBeNull();
});

it("does not wait forever for an API that hangs", async () => {
  network.mockImplementation(async () => Response.json(settings));
  const { getPublicSettings } = await open();
  await getPublicSettings("ar");

  expect(firstCall()[1].signal).toBeInstanceOf(AbortSignal);
});
