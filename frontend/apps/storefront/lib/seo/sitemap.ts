import { locales } from "@dar-khadija/i18n";
import { absoluteUrl } from "../metadata";

export function xml(root: "sitemapindex" | "urlset", rows: string[]) {
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<${root} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${rows.join("\n")}
</${root}>`,
    { headers: { "Content-Type": "application/xml; charset=utf-8" } },
  );
}

export const locationOf = (path: string) =>
  absoluteUrl(path).replaceAll("&", "&amp;").replaceAll("'", "&apos;");

/** Only content with a known modification date gets lastmod. A crawl is not a change. */
export function addresses(path: string, updatedAt?: string) {
  const urls = locales.map((lang) => ({ lang, href: locationOf(`/${lang}${path}`) }));
  const links = [...urls, { lang: "x-default", href: locationOf("/ar" + path) }]
    .map(({ lang, href }) => `<xhtml:link rel="alternate" hreflang="${lang}" href="${href}"/>`)
    .join("");
  const date = updatedAt ? `<lastmod>${new Date(updatedAt).toISOString()}</lastmod>` : "";
  return urls.map(({ href }) => `<url><loc>${href}</loc>${date}${links}</url>`);
}
