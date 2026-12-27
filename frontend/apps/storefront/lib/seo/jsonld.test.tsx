// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { HomeJsonLd, BreadcrumbJsonLd } from "./jsonld";

const settings = { brandName: "دار <خديجة", phones: [], socialLinks: [], address: null };
it("escapes shop text, omits missing details and describes the localized search", () => {
  const html = renderToStaticMarkup(<HomeJsonLd locale="ar" settings={settings} />);
  expect(html).toContain("دار \\u003cخديجة");
  const [shop, website] = JSON.parse(html.slice(html.indexOf(">") + 1, html.lastIndexOf("<")))[
    "@graph"
  ];
  expect(shop).toMatchObject({
    "@type": "Organization",
    name: settings.brandName,
    logo: expect.any(String),
  });
  for (const field of ["telephone", "sameAs", "address"]) expect(shop).not.toHaveProperty(field);
  expect(website).toMatchObject({
    "@type": "WebSite",
    potentialAction: {
      "@type": "SearchAction",
      target: expect.stringContaining("/ar/search?q={search_term_string}"),
    },
  });
});
it("includes public contact details and never reads a private one", () => {
  const html = renderToStaticMarkup(
    <HomeJsonLd
      locale="en"
      settings={{
        ...settings,
        address: "Cairo",
        phones: [{ label: "Call", number: "+201000000000", isWhatsApp: false }],
        socialLinks: [{ platform: "Facebook", url: "https://example.com/shop" }],
      }}
    />,
  );
  expect(html).toContain('"telephone":["+201000000000"]');
  expect(html).toContain('"sameAs":["https://example.com/shop"]');
  expect(html).toContain('"address":"Cairo"');
});
it("numbers breadcrumbs and resolves their links", () => {
  const html = renderToStaticMarkup(
    <BreadcrumbJsonLd
      items={[
        { label: "Home", href: "/en" },
        { label: "Dresses", href: "/en/c/dresses" },
      ]}
    />,
  );
  expect(html).toContain('"@type":"BreadcrumbList"');
  expect(html).toContain('"position":2');
  expect(html).toMatch(/https?:.*\/en\/c\/dresses/);
});
