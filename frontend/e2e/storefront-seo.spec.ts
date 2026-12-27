import { expect, test, type Page } from "@playwright/test";
import type { components } from "../packages/api-client/src/schema";
import { api, makeCategory, makeProduct, read } from "./support/catalog";
import { newPhone, registerCustomer, storefront } from "./support/customer";
import { dashboardUrl, signIn } from "./support/dashboard";

async function sitemap(page: Page, path: string, root: "sitemapindex" | "urlset") {
  const response = await page.request.get(new URL(path, storefront).href);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("xml");
  return page.evaluate(
    ({ xml, root }) => {
      const doc = new DOMParser().parseFromString(xml, "application/xml");
      const tree = doc.documentElement;
      if (
        tree.localName !== root ||
        tree.namespaceURI !== "http://www.sitemaps.org/schemas/sitemap/0.9"
      )
        throw new Error("Invalid sitemap");
      return [...tree.children].map((row) => ({
        url: row.querySelector("loc")?.textContent ?? "",
        date: row.querySelector("lastmod")?.textContent,
        links: Object.fromEntries(
          [...row.getElementsByTagNameNS("http://www.w3.org/1999/xhtml", "link")].map((link) => [
            link.getAttribute("hreflang"),
            link.getAttribute("href"),
          ]),
        ),
      }));
    },
    { xml: await response.text(), root },
  );
}

async function checkPage(page: Page, url: string, languages: Record<string, string>) {
  const response = await page.request.get(url, {
    maxRedirects: 0,
    headers: { "User-Agent": "Twitterbot" },
  });
  expect(response.status(), url).toBe(200);
  const meta = await page.evaluate(
    (html) => {
      const doc = new DOMParser().parseFromString(html, "text/html");
      const content = (key: string) =>
        doc.head
          .querySelector(`meta[name="${key}"],meta[property="${key}"]`)
          ?.getAttribute("content");
      return {
        title: doc.title,
        description: content("description"),
        card: content("twitter:card"),
        image: content("og:image"),
        twitterImage: content("twitter:image"),
        canonical: doc.head.querySelector('link[rel="canonical"]')?.getAttribute("href"),
        links: Object.fromEntries(
          [...doc.head.querySelectorAll("link[hreflang]")].map((link) => [
            link.getAttribute("hreflang"),
            link.getAttribute("href"),
          ]),
        ),
        graph: JSON.parse(
          doc.querySelector('script[type="application/ld+json"]')?.textContent ?? "{}",
        )["@graph"],
      };
    },
    await response.text(),
  );
  expect(meta.canonical).toBe(url);
  expect(meta.links).toEqual(languages);
  expect(meta.title).toBeTruthy();
  expect(meta.description).toBeTruthy();
  if (!meta.image) throw new Error("Missing Open Graph image");
  expect(meta.image).toMatch(/^https?:/);
  expect(meta.card).toBe("summary_large_image");
  expect(meta.twitterImage).toBe(meta.image);
  const path = new URL(url).pathname.slice(3);
  if (!path) {
    const preview = await page.request.get(meta.image);
    expect(preview.status()).toBe(200);
    expect(preview.headers()["content-type"]).toMatch(/^image\//);
    expect(meta.graph).toMatchObject([
      {
        "@type": "Organization",
        name: expect.any(String),
        logo: expect.stringMatching(/^https?:/),
      },
      { "@type": "WebSite", url: expect.any(String), potentialAction: { "@type": "SearchAction" } },
    ]);
    return;
  }
  const trail = meta.graph.at(-1);
  expect(trail["@type"]).toBe("BreadcrumbList");
  expect(trail.itemListElement.length).toBeGreaterThanOrEqual(2);
  for (const [i, item] of trail.itemListElement.entries())
    expect(item).toMatchObject({
      "@type": "ListItem",
      position: i + 1,
      name: expect.any(String),
      item: expect.stringMatching(/^https?:/),
    });
  if (path.startsWith("/p/")) {
    expect(meta.graph[0]).toMatchObject({
      "@type": "Product",
      name: expect.any(String),
      image: expect.arrayContaining([expect.any(String)]),
      brand: { "@type": "Brand" },
      offers: {
        "@type": "Offer",
        price: expect.any(Number),
        priceCurrency: "EGP",
        availability: expect.stringContaining("https://schema.org/"),
      },
    });
  }
  if (path.startsWith("/p/") || path.startsWith("/c/")) {
    const image = await page.request.get(meta.image);
    expect(image.status()).toBe(200);
    expect(image.headers()["content-type"]).toContain("image/jpeg");
  }
}

test("the sitemap lists public pages in both languages and drops hidden products", async ({
  browser,
}) => {
  test.setTimeout(150000);
  const page = await browser.newPage({ baseURL: dashboardUrl });
  const index = await sitemap(page, "/sitemap.xml", "sitemapindex");
  expect(index.map((x) => x.url)).toEqual(
    expect.arrayContaining([
      storefront + "/sitemap/pages.xml",
      storefront + "/sitemap/categories.xml",
    ]),
  );
  await signIn(page);
  const run = Date.now().toString(36);
  for (const key of ["about", "returns"]) {
    const path = "/pages/" + key;
    const current = await read<components["schemas"]["PageDetails"]>(page, path);
    if (current.publishedAt) continue;
    const saved = await api(page, "PUT", path + "/draft", {
      ...current.draft,
      version: current.version,
      titleAr: "دار خديجة",
      titleEn: "Dar Khadija",
      bodyHtmlAr: "<p>دار خديجة</p>",
      bodyHtmlEn: "<p>Dar Khadija</p>",
    });
    expect(saved.ok(), await saved.text()).toBe(true);
    expect(
      (await api(page, "POST", path + "/publish", { version: (await saved.json()).version })).ok(),
    ).toBe(true);
  }
  const id = await makeCategory(page, "فساتين", "Dresses " + run, false);
  const item = await makeProduct(
    page,
    id,
    { ar: "فستان", en: "Dress " + run },
    { stock: 2, publish: true, picture: true },
  );
  const category = await read<components["schemas"]["CategoryView"]>(page, "/categories/" + id);
  const product = await read<components["schemas"]["ProductView"]>(page, "/products/" + item);
  try {
    const readEntries = async () => {
      const parts = await sitemap(page, "/sitemap.xml", "sitemapindex");
      return (await Promise.all(parts.map(({ url }) => sitemap(page, url, "urlset")))).flat();
    };
    // An existing shop can already have a product part before this publication reaches the cache.
    const productUrl = storefront + "/ar/p/" + product.slug;
    const urlsNow = async () => (await readEntries()).map(({ url }) => url);
    await expect.poll(urlsNow, { timeout: 35000 }).toContain(productUrl);
    const entries = await readEntries();
    const urls = entries.map((entry) => entry.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const path of [
      "",
      "/new",
      "/best-sellers",
      "/reviews",
      "/contact",
      "/about",
      "/policies/returns",
      "/c/" + category.slug,
      "/p/" + product.slug,
    ]) {
      for (const lang of ["ar", "en"]) expect(urls).toContain(storefront + "/" + lang + path);
    }
    for (const { url, links, date } of entries) {
      const path = new URL(url).pathname.slice(3);
      const ar = storefront + "/ar" + path;
      const languages = { ar, en: storefront + "/en" + path, "x-default": ar };
      expect(links).toEqual(languages);
      if (/^\/(c|p|about|policies)\b/.test(path)) expect(Date.parse(date ?? "")).toBeGreaterThan(0);
      await checkPage(page, url, languages);
    }
    expect((await api(page, "POST", `/products/${item}/archive`)).ok()).toBe(true);
    await expect.poll(urlsNow, { timeout: 35000 }).not.toContain(productUrl);
  } finally {
    await api(page, "DELETE", "/products/" + item);
    await api(page, "DELETE", "/categories/" + id);
    await page.close();
  }
});

test("robots, health and private pages", async ({ page }) => {
  const robots = await (await page.request.get("/robots.txt")).text();
  for (const rule of [
    "User-Agent: *",
    "Disallow: /api/",
    "Allow: /api/share-image/",
    "Sitemap: " + storefront + "/sitemap.xml",
  ])
    expect(robots.toLowerCase()).toContain(rule.toLowerCase());
  const health = await page.request.get("/health");
  expect(health.status()).toBe(200);
  expect(await health.text()).toBe("");
  await registerCustomer(page.context(), newPhone(), "سلمى أحمد");
  for (const path of ["cart", "favorites", "account", "checkout", "search", "login"]) {
    const response = await page.request.get("/ar/" + path, {
      maxRedirects: 0,
      headers: { "User-Agent": "Twitterbot" },
    });
    expect(response.status(), path).toBe(200);
    expect(await response.text(), path).toMatch(/<meta name="robots" content="noindex/);
  }
});
