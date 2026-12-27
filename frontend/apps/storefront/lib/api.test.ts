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

const incoming = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => incoming.headers }));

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

it("uses the shared listing page size", async () => {
  const { LISTING_PAGE_SIZE } = await open();
  expect(LISTING_PAGE_SIZE).toBe(24);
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

describe("a category page", () => {
  const ar = { category: { id: 4, slug: "dresses", name: "فساتين" }, redirectTo: null };
  const en = { category: { ...ar.category, name: "Dresses" }, redirectTo: null };
  const missing = async () =>
    Response.json({ code: "CATEGORY_NOT_FOUND", status: 404, title: "" }, { status: 404 });

  it("is asked for in its language under the catalogue's tag, one copy per language", async () => {
    network.mockResolvedValueOnce(Response.json(ar)).mockResolvedValueOnce(Response.json(en));
    const { getCategoryPage } = await open();
    expect(await getCategoryPage("ar", "dresses")).toEqual(ar);
    expect(await getCategoryPage("en", "dresses")).toEqual(en);
    const [request, options] = firstCall();
    expect(request.url).toBe("https://api.test/api/v1/categories/dresses?lang=ar");
    expect(network.mock.calls[1]?.[0].url).toBe(
      "https://api.test/api/v1/categories/dresses?lang=en",
    );
    expect(options).toMatchObject({ next: { tags: ["catalog"], revalidate: 25 } });
  });

  it("passes an old slug's redirect on as it is", async () => {
    const moved = { category: null, redirectTo: "gowns" };
    network.mockResolvedValueOnce(Response.json(moved));
    const { getCategoryPage } = await open();
    expect(await getCategoryPage("ar", "dresses")).toEqual(moved);
  });

  it("is nothing when the category is hidden, unknown or not a slug at all", async () => {
    network
      .mockImplementationOnce(missing)
      .mockResolvedValueOnce(
        Response.json({ code: "VALIDATION_FAILED", status: 400, title: "" }, { status: 400 }),
      );
    const { getCategoryPage } = await open();
    expect(await getCategoryPage("ar", "hidden")).toBeNull();
    expect(await getCategoryPage("ar", "Not_A_Slug")).toBeNull();
  });

  it("keeps the last good copy when a refresh fails, and never turns an outage into not found", async () => {
    network.mockResolvedValueOnce(Response.json(ar)).mockRejectedValue(new TypeError("offline"));
    const { getCategoryPage } = await open();
    await getCategoryPage("ar", "dresses");
    expect(await getCategoryPage("ar", "dresses")).toEqual(ar);
    await expect(getCategoryPage("en", "dresses")).rejects.toThrow();
  });

  it("forgets a category once it is not found, so made-up addresses are never kept", async () => {
    network
      .mockResolvedValueOnce(Response.json(ar))
      .mockImplementationOnce(missing)
      .mockRejectedValue(new TypeError("offline"));
    const { getCategoryPage } = await open();
    await getCategoryPage("ar", "dresses");
    expect(await getCategoryPage("ar", "dresses")).toBeNull();
    await expect(getCategoryPage("ar", "dresses")).rejects.toThrow();
  });
});

describe("a product listing", () => {
  const card = { id: 7, slug: "abaya", name: "عباية" };
  const page = (items: unknown[], number = 1) => ({ items, page: number, pageSize: 24, total: 30 });

  it("asks with its parameters in one order whatever order they are given in", async () => {
    network.mockImplementation(async () => Response.json(page([card], 2)));
    const { getProducts } = await open();
    await getProducts("en", { onSale: true, page: 2, sort: "price_asc", category: "dresses" });
    await getProducts("en", { category: "dresses", sort: "price_asc", page: 2, onSale: true });
    const urls = network.mock.calls.map(([request]) => request.url);
    expect(urls[0]).toBe(
      "https://api.test/api/v1/products?lang=en&category=dresses&sort=price_asc&page=2&pageSize=24&onSale=true",
    );
    expect(urls[1]).toBe(urls[0]);
  });

  it("leaves out the default order, page 1 and chips that are off", async () => {
    network.mockImplementation(async () => Response.json(page([card])));
    const { getProducts } = await open();
    await getProducts("ar", { collection: "new", sort: "recommended", page: 1, inStock: false });
    expect(firstCall()[0].url).toBe(
      "https://api.test/api/v1/products?lang=ar&collection=new&page=1&pageSize=24",
    );
  });

  it("is kept under the catalogue's tags, the category's own and best-sellers for that list", async () => {
    network.mockImplementation(async () => Response.json(page([card])));
    const { getProducts } = await open();
    await getProducts("ar", { category: "dresses", categoryId: 4, page: 1 });
    await getProducts("ar", { collection: "best-sellers", page: 1 });
    expect(network.mock.calls[0]?.[1]).toMatchObject({
      next: { tags: ["catalog", "settings", "category:4"], revalidate: 25 },
    });
    expect(network.mock.calls[0]?.[0].url).not.toContain("categoryId");
    expect(network.mock.calls[1]?.[1]).toMatchObject({
      next: { tags: ["catalog", "settings", "best-sellers"], revalidate: 25 },
    });
  });

  it("keeps a copy per language and query, and the last good one when a refresh fails", async () => {
    network
      .mockResolvedValueOnce(Response.json(page([card])))
      .mockResolvedValueOnce(Response.json(page([{ ...card, name: "Abaya" }])))
      .mockRejectedValue(new TypeError("offline"));
    const { getProducts } = await open();
    await getProducts("ar", { category: "dresses", page: 1 });
    await getProducts("en", { category: "dresses", page: 1 });
    expect(await getProducts("ar", { category: "dresses", page: 1 })).toEqual(page([card]));
    expect((await getProducts("en", { category: "dresses", page: 1 }))?.items[0]).toMatchObject({
      name: "Abaya",
    });
    await expect(getProducts("ar", { category: "dresses", page: 2 })).rejects.toThrow();
  });

  it("is nothing for a category that is not found", async () => {
    network.mockResolvedValueOnce(
      Response.json({ code: "CATEGORY_NOT_FOUND", status: 404, title: "" }, { status: 404 }),
    );
    const { getProducts } = await open();
    expect(await getProducts("ar", { category: "hidden", page: 1 })).toBeNull();
  });

  it("is an empty first page while building without an API, as CI does", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    network.mockRejectedValue(new TypeError("offline"));
    const { getProducts } = await open();
    expect(await getProducts("ar", { collection: "new", page: 1 })).toEqual({
      items: [],
      page: 1,
      pageSize: 24,
      total: 0,
      didYouMean: null,
      tagName: null,
    });
  });
});

describe("what customers say", () => {
  const answerOf = (items: unknown[], page = 1) => ({
    items,
    page,
    pageSize: 12,
    total: 13,
    rating: { average: 4.5, count: 20 },
  });

  it("is asked for in its language, by stars and page, and kept under the tags that change it", async () => {
    network.mockImplementation(async () => Response.json(answerOf([{ id: 1 }])));
    const { getReviews } = await open();
    expect(await getReviews("ar", undefined, 1)).toEqual(answerOf([{ id: 1 }]));
    await getReviews("en", 5, 2);

    expect(network.mock.calls.map(([request]) => new URL(request.url).search)).toEqual([
      "?lang=ar&page=1",
      "?lang=en&stars=5&page=2",
    ]);
    expect(firstCall()[1]).toMatchObject({
      next: { tags: ["reviews", "catalog"], revalidate: 25 },
    });
  });

  it("stays when a refresh fails, and says so when it was never read", async () => {
    const { getReviews } = await open();
    network.mockResolvedValueOnce(Response.json(answerOf([{ id: 1 }])));
    await getReviews("ar", undefined, 1);
    network.mockRejectedValue(new TypeError("offline"));
    expect(await getReviews("ar", undefined, 1)).toEqual(answerOf([{ id: 1 }]));
    await expect(getReviews("ar", 5, 1)).rejects.toThrow("NETWORK_ERROR");
  });

  it("does not remember pages past the end, whose numbers anyone can make up", async () => {
    const { getReviews } = await open();
    network.mockResolvedValueOnce(Response.json(answerOf([], 900)));
    await getReviews("ar", undefined, 900);
    network.mockRejectedValue(new TypeError("offline"));
    await expect(getReviews("ar", undefined, 900)).rejects.toThrow("NETWORK_ERROR");
  });

  it("is empty while building without an API, as CI does", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    network.mockRejectedValue(new TypeError("offline"));
    const { getReviews } = await open();
    expect(await getReviews("ar", undefined, 1)).toMatchObject({ items: [], total: 0 });
  });
});

describe("a list of what one shopper typed or chose", () => {
  const list = { items: [], page: 1, pageSize: 24, total: 0, didYouMean: "فستان" };
  const facets = { total: 0, colors: [] };
  const sent = (index = 0) => network.mock.calls[index]?.[0].headers;

  beforeEach(() => {
    vi.stubEnv("SHOPPER_ADDRESS_HEADER", "x-real-address");
    vi.stubEnv("REVALIDATION_SECRET", "shared-secret");
    incoming.headers = new Headers({
      "x-real-address": "203.0.113.7",
      "x-forwarded-for": "198.51.100.1",
      "cf-connecting-ip": "198.51.100.2",
      "x-dk-shopper-address": "198.51.100.3",
    });
    network.mockImplementation(async (request) =>
      Response.json(request.url.includes("facets") ? facets : list),
    );
  });

  it("says who asks, from the named header only, with the shared secret", async () => {
    const { getProducts } = await open();
    expect(await getProducts("ar", { q: "فستن", page: 1 })).toEqual(list);
    expect(sent()?.get("X-Dk-Shopper-Address")).toBe("203.0.113.7");
    expect(sent()?.get("X-Dk-Storefront-Secret")).toBe("shared-secret");
    expect(JSON.stringify([...(sent() ?? [])])).not.toContain("198.51.100");
  });

  it("does not trust another header when the named one is missing", async () => {
    incoming.headers.delete("x-real-address");
    const { getProducts } = await open();
    await getProducts("ar", { q: "فستان", page: 1 });
    expect(sent()?.has("X-Dk-Shopper-Address")).toBe(false);
    expect(sent()?.has("X-Dk-Storefront-Secret")).toBe(false);
  });

  it("sends nothing about her without the setting, and says so once", async () => {
    vi.stubEnv("SHOPPER_ADDRESS_HEADER", "");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { getProducts } = await open();
    await getProducts("ar", { q: "فستان", page: 1 });
    await getProducts("ar", { q: "عباية", page: 1 });
    expect(sent()?.has("X-Dk-Shopper-Address")).toBe(false);
    expect(warn).toHaveBeenCalledOnce();
  });

  it("is never kept by Next.js, and neither are the filters' counts", async () => {
    const { getFacets, getProducts } = await open();
    await getProducts("ar", { q: "فستان", page: 1 });
    await getFacets("ar", { category: "dresses", colors: ["black"] });
    for (const [, options] of network.mock.calls) {
      expect(options).toMatchObject({ cache: "no-store" });
      expect(options).not.toHaveProperty("next");
    }
    expect(network.mock.calls[1]?.[0].url).toContain("/api/v1/search/facets?");
    expect(sent(1)?.get("X-Dk-Shopper-Address")).toBe("203.0.113.7");
  });

  it("keeps the secret out of the other calls", async () => {
    const { getProducts } = await open();
    await getProducts("ar", { category: "dresses", page: 1 });
    expect(sent()?.has("X-Dk-Storefront-Secret")).toBe(false);
    expect(sent()?.has("X-Dk-Shopper-Address")).toBe(false);
  });

  it("tells a refusal for searching too often from other errors", async () => {
    network.mockResolvedValue(
      Response.json({ code: "RATE_LIMITED", status: 429, title: "" }, { status: 429 }),
    );
    const { getProducts, isRateLimited } = await open();
    const error = await getProducts("ar", { q: "فستان", page: 1 }).catch((reason) => reason);
    expect(isRateLimited(error)).toBe(true);
    expect(isRateLimited(new TypeError("offline"))).toBe(false);
  });
});

it("checks health without caching, including failures", async () => {
  const { isHealthy } = await open();
  network
    .mockResolvedValueOnce(new Response(null, { status: 200 }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockRejectedValueOnce(new Error("offline"));
  expect(await isHealthy()).toBe(true);
  expect(network).toHaveBeenCalledWith(
    new URL("https://api.test/health"),
    expect.objectContaining({ cache: "no-store" }),
  );
  expect(await isHealthy()).toBe(false);
  expect(await isHealthy()).toBe(false);
});
