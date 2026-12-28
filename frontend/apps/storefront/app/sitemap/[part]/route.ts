import { getSitemap, getSitemapProducts } from "@/lib/api";
import { addresses, xml } from "@/lib/seo/sitemap";
import { isPolicyKey, pagePath } from "@/lib/tags";

export async function GET(_request: Request, { params }: RouteContext<"/sitemap/[part]">) {
  const { part } = await params;
  if (part === "pages.xml") {
    const { pages } = await getSitemap();
    const fixed = ["", "/new", "/best-sellers", "/reviews", "/contact"];
    return xml("urlset", [
      ...fixed.flatMap((path) => addresses(path)),
      ...pages.flatMap(({ key, updatedAt }) =>
        key === "about" || isPolicyKey(key) ? addresses(pagePath(key), updatedAt) : [],
      ),
    ]);
  }
  if (part === "categories.xml") {
    const { categories } = await getSitemap();
    return xml(
      "urlset",
      categories.flatMap(({ slug, updatedAt }) =>
        addresses("/c/" + encodeURIComponent(slug), updatedAt),
      ),
    );
  }
  const page = Number(/^products-([1-9]\d{0,5})\.xml$/.exec(part)?.[1]);
  if (!page || page > (await getSitemap()).productPages) return new Response(null, { status: 404 });
  const products = await getSitemapProducts(page);
  return xml(
    "urlset",
    products.flatMap(({ slug, updatedAt }) =>
      addresses("/p/" + encodeURIComponent(slug), updatedAt),
    ),
  );
}
