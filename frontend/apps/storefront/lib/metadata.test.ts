// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import type { PublicPage } from "./api";
import {
  createHomeMetadata,
  createListingMetadata,
  createMetadata,
  createPageMetadata,
} from "./metadata";

const seoDefaults = vi.hoisted(() => ({
  current: { title: null, description: null, imageUrl: null } as Record<string, string | null>,
}));
vi.mock("./api", () => ({
  getPublicSettings: async () => ({ brandName: "دار خديجة", seoDefaults: seoDefaults.current }),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => `site ${key}`,
}));

const page: PublicPage = {
  key: "about",
  title: "من نحن",
  bodyHtml: "<p>نص</p>",
  heroImageUrl: null,
  seoTitle: null,
  seoDescription: null,
  publishedAt: "2026-12-01T09:20:00Z",
};

beforeEach(() => {
  seoDefaults.current = { title: null, description: null, imageUrl: null };
});

it("uses the site's own texts until the dashboard has some", async () => {
  expect(await createMetadata("ar")).toMatchObject({
    title: { default: "site title", template: "site template" },
    description: "site description",
  });

  seoDefaults.current = { title: "أزياء", description: "وصف", imageUrl: "https://cdn.test/a.webp" };
  expect(await createMetadata("ar")).toMatchObject({
    title: { default: "أزياء", template: "site template" },
    description: "وصف",
    openGraph: { images: "https://cdn.test/a.webp" },
  });
});

it("fills what a page leaves empty", async () => {
  seoDefaults.current = { title: "أزياء", description: "وصف", imageUrl: "https://cdn.test/a.webp" };
  expect(await createPageMetadata(page, "ar")).toMatchObject({
    title: "من نحن",
    description: "وصف",
    openGraph: { title: "من نحن", images: "https://cdn.test/a.webp" },
  });

  const full = {
    ...page,
    seoTitle: "قصة دار خديجة",
    seoDescription: "كيف بدأنا",
    heroImageUrl: "https://cdn.test/hero.webp",
  };
  expect(await createPageMetadata(full, "ar")).toMatchObject({
    title: { absolute: "قصة دار خديجة" },
    description: "كيف بدأنا",
    openGraph: { title: "قصة دار خديجة", images: "https://cdn.test/hero.webp" },
  });
});

it("sends search engines from a filtered list to the whole one", async () => {
  const listing = { title: "فساتين", path: "/c/dresses", page: 2 };
  expect(await createListingMetadata("ar", listing)).toMatchObject({
    robots: undefined,
    alternates: { canonical: "/ar/c/dresses?page=2" },
  });
  expect(await createListingMetadata("ar", { ...listing, filtered: true })).toMatchObject({
    robots: { index: false, follow: true },
    alternates: { canonical: "/ar/c/dresses", languages: { en: "/en/c/dresses" } },
  });
});

it("links the home page and published pages in both languages, defaulting to Arabic", async () => {
  for (const locale of ["ar", "en"] as const) {
    for (const [path, meta] of [
      ["", await createHomeMetadata(locale)],
      ["/about", await createPageMetadata(page, locale)],
      ["/policies/returns", await createPageMetadata({ ...page, key: "returns" }, locale)],
    ] as const) {
      expect(meta.alternates).toEqual({
        canonical: `/${locale}${path}`,
        languages: {
          ar: "/ar" + path,
          en: "/en" + path,
          "x-default": "/ar" + path,
        },
      });
      expect(meta.openGraph).toMatchObject({
        url: `/${locale}${path}`,
        images: expect.any(String),
      });
    }
    expect(await createMetadata(locale)).toMatchObject({
      twitter: { card: "summary_large_image" },
    });
  }
});
