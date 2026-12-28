import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/metadata";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", disallow: "/api/", allow: "/api/share-image/" },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
