import { connection } from "next/server";
import { getSitemap } from "@/lib/api";
import { locationOf, xml } from "@/lib/seo/sitemap";

export async function GET() {
  // A release can be built without a database. Read the tagged data at request time.
  await connection();
  const { productPages } = await getSitemap();
  const parts = [
    "pages",
    "categories",
    ...Array.from({ length: productPages }, (_, i) => `products-${i + 1}`),
  ];
  return xml(
    "sitemapindex",
    parts.map((part) => `<sitemap><loc>${locationOf(`/sitemap/${part}.xml`)}</loc></sitemap>`),
  );
}
