// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const settings = {
  brandName: "دار خديجة",
  whatsApp: "+201012345678",
  phones: [],
  address: "القاهرة",
  mapUrl: null,
  workingHours: null,
  socialLinks: [],
  publishedPages: ["about"],
  announcement: null,
  seoDefaults: { title: "دار خديجة", description: null, imageUrl: null },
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

it("asks in the page's language and keeps the answer for 25 seconds, under its tag", async () => {
  network.mockImplementation(async () => Response.json(settings));
  const { getPublicSettings } = await open();

  expect(await getPublicSettings("ar")).toEqual(settings);

  const [request, options] = firstCall();
  expect(request.url).toBe("https://api.test/api/v1/settings/public?lang=ar");
  expect(options).toMatchObject({ next: { tags: ["settings"], revalidate: 25 } });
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
    publishedPages: [],
    announcement: null,
    freeShippingThreshold: null,
    lowStockThreshold: 5,
    seoDefaults: { title: null, description: null, imageUrl: null },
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

describe("a page", () => {
  const page = { key: "terms", title: "الشروط", bodyHtml: "<p>نص</p>" };
  const missing = async () =>
    Response.json({ code: "PAGE_NOT_FOUND", status: 404, title: "" }, { status: 404 });
  const broken = async () => Response.json({}, { status: 503 });

  it("is asked for in its language and kept under its own tag", async () => {
    network.mockImplementation(async () => Response.json(page));
    const { getPublicPage } = await open();

    expect(await getPublicPage("terms", "ar")).toEqual(page);
    const [request, options] = firstCall();
    expect(request.url).toBe("https://api.test/api/v1/pages/terms?lang=ar");
    expect(options).toMatchObject({ next: { tags: ["content:terms"], revalidate: 25 } });
  });

  it("is nothing when it was never published", async () => {
    network.mockImplementation(missing);
    const { getPublicPage } = await open();

    expect(await getPublicPage("terms", "ar")).toBeNull();
  });

  it("stays when a refresh fails, and is never mistaken for one that does not exist", async () => {
    network.mockImplementationOnce(async () => Response.json(page)).mockImplementation(broken);
    const { getPublicPage } = await open();
    await getPublicPage("terms", "ar");

    expect(await getPublicPage("terms", "ar")).toEqual(page);
    await expect(getPublicPage("terms", "en")).rejects.toThrow();
  });

  it("is nothing while building without an API, as CI does", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    network.mockRejectedValue(new TypeError("fetch failed"));
    const { getPublicPage } = await open();

    expect(await getPublicPage("terms", "ar")).toBeNull();
  });
});

vi.mock("next-intl/server", async () => {
  const { createTranslator } = await import("next-intl");
  return {
    getTranslations: async ({ locale }: { locale: "ar" | "en" }) =>
      createTranslator({
        locale,
        messages: (await import(`../../../packages/i18n/src/messages/${locale}.json`)).default,
        namespace: "storefront.home",
      }),
  };
});

describe("home", () => {
  it("keeps the last good sections for each language under all four tags", async () => {
    const ar = { sections: [{ type: "Hero", title: "الصيف" }] };
    const en = { sections: [{ type: "Hero", title: "Summer" }] };
    network.mockResolvedValueOnce(Response.json(ar)).mockResolvedValueOnce(Response.json(en));
    const { getHome } = await open();
    expect(await getHome("ar")).toEqual(ar);
    expect(await getHome("en")).toEqual(en);
    const [request, options] = firstCall();
    expect(request.url).toBe("https://api.test/api/v1/home?lang=ar");
    expect(network.mock.calls[1]?.[0].url).toBe("https://api.test/api/v1/home?lang=en");
    expect(options).toMatchObject({
      next: { tags: ["home", "catalog", "best-sellers", "settings"], revalidate: 25 },
    });
    network
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(Response.json({}, { status: 503 }));
    expect(await getHome("ar")).toEqual(ar);
    expect(await getHome("en")).toEqual(en);
  });

  it("uses the local hero only until a good answer, even if all sections are hidden", async () => {
    const { getHome } = await open();
    network.mockRejectedValue(new TypeError("offline"));
    expect((await getHome("ar")).sections).toMatchObject([
      { type: "Hero", title: "أناقة مُفصلة لكِ", buttonText: "تسوّقي الجديد", buttonLink: "/new" },
    ]);
    expect((await getHome("en")).sections).toMatchObject([
      {
        type: "Hero",
        title: "Elegance tailored for you",
        buttonText: "Shop new in",
        buttonLink: "/new",
      },
    ]);
    network.mockResolvedValueOnce(Response.json({ sections: [] }));
    expect(await getHome("ar")).toEqual({ sections: [] });
    expect(await getHome("ar")).toEqual({ sections: [] });
  });
});

describe("best sellers", () => {
  const card = { id: 7, slug: "abaya", name: "عباية" };
  const page = (items: unknown[], number = 1) => ({ items, page: number, pageSize: 24, total: 30 });

  it("asks for one page in its language, 24 at a time, under the catalogue's tags", async () => {
    network.mockResolvedValueOnce(Response.json(page([card], 2)));
    const { getBestSellers } = await open();
    expect(await getBestSellers("en", 2)).toEqual(page([card], 2));
    const [request, options] = firstCall();
    expect(request.url).toBe(
      "https://api.test/api/v1/products/best-sellers?lang=en&page=2&pageSize=24",
    );
    expect(options).toMatchObject({
      next: { tags: ["best-sellers", "catalog", "settings"], revalidate: 25 },
    });
  });

  it("keeps the last good copy of each page and language when a refresh fails", async () => {
    network
      .mockResolvedValueOnce(Response.json(page([card])))
      .mockRejectedValueOnce(new TypeError("offline"));
    const { getBestSellers } = await open();
    await getBestSellers("ar", 1);
    expect(await getBestSellers("ar", 1)).toEqual(page([card]));
    network.mockRejectedValueOnce(new TypeError("offline"));
    await expect(getBestSellers("en", 1)).rejects.toThrow();
  });

  it("is an empty first page while building without an API, as CI does", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    network.mockRejectedValue(new TypeError("offline"));
    const { getBestSellers } = await open();
    expect(await getBestSellers("ar", 1)).toEqual({ items: [], page: 1, pageSize: 24, total: 0 });
  });

  it("does not keep an out-of-range page as the last good copy", async () => {
    network
      .mockResolvedValueOnce(Response.json(page([], 3)))
      .mockRejectedValueOnce(new TypeError("offline"));
    const { getBestSellers } = await open();
    expect(await getBestSellers("en", 3)).toEqual(page([], 3));
    await expect(getBestSellers("en", 3)).rejects.toMatchObject({ code: "NETWORK_ERROR" });
  });
});

describe("categories", () => {
  it("uses the catalog tag and remembers the last tree in each language", async () => {
    const ar = [{ id: 1, slug: "dresses", name: "فساتين", total: 0, children: [] }];
    const en = [{ ...ar[0], name: "Dresses" }];
    network.mockResolvedValueOnce(Response.json(ar)).mockResolvedValueOnce(Response.json(en));
    const { getCategories } = await open();
    expect(await getCategories("ar")).toEqual(ar);
    expect(await getCategories("en")).toEqual(en);
    expect(firstCall()[0].url).toBe("https://api.test/api/v1/categories?lang=ar");
    expect(firstCall()[1]).toMatchObject({ next: { tags: ["catalog"], revalidate: 25 } });
    network.mockRejectedValue(new TypeError("offline"));
    expect(await getCategories("ar")).toEqual(ar);
    expect(await getCategories("en")).toEqual(en);
  });

  it("uses an empty menu before a successful read and respects a later empty tree", async () => {
    const { getCategories } = await open();
    network.mockRejectedValueOnce(new TypeError("offline"));
    expect(await getCategories("ar")).toEqual([]);
    network.mockResolvedValueOnce(Response.json([{ id: 1, slug: "dresses", name: "فساتين" }]));
    expect(await getCategories("ar")).toHaveLength(1);
    network.mockResolvedValueOnce(Response.json([]));
    expect(await getCategories("ar")).toEqual([]);
    network.mockRejectedValueOnce(new TypeError("offline"));
    expect(await getCategories("ar")).toEqual([]);
  });
});
