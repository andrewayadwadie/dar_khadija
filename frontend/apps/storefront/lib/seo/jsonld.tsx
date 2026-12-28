import type { Locale } from "@dar-khadija/i18n";
import logo from "@dar-khadija/ui/icons/apple-touch-icon.png";
import type {
  BreadcrumbList,
  Graph,
  Organization,
  WebSite,
  WithActionConstraints,
  SearchAction,
} from "schema-dts";
import type { PublicSettings } from "../api";
import { absoluteUrl } from "../metadata";

export function JsonLd({ items }: { items: Graph["@graph"] }) {
  const graph: Graph = { "@context": "https://schema.org", "@graph": items };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(graph).replace(/</g, "\\u003c") }}
    />
  );
}

type Shop = Pick<PublicSettings, "brandName" | "address" | "phones" | "socialLinks">;
export function HomeJsonLd({ locale, settings }: { locale: Locale; settings: Shop }) {
  const { brandName: name, address, phones, socialLinks } = settings;
  const url = absoluteUrl("/" + locale);
  const shop: Organization = {
    "@type": "Organization",
    name,
    url,
    logo: absoluteUrl(logo.src),
    address: address || undefined,
    telephone: phones.length ? phones.map((phone) => phone.number) : undefined,
    sameAs: socialLinks.length ? socialLinks.map((link) => link.url) : undefined,
  };
  const potentialAction: WithActionConstraints<SearchAction> = {
    "@type": "SearchAction",
    target: url + "/search?q={search_term_string}",
    "query-input": "required name=search_term_string",
  };
  const website: WebSite = {
    "@type": "WebSite",
    name,
    url,
    inLanguage: locale,
    potentialAction,
  };
  return <JsonLd items={[shop, website]} />;
}

type Crumb = { label: string; href?: string };
export function breadcrumbList(items: Crumb[]): BreadcrumbList {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map(({ label, href }, index) => ({
      "@type": "ListItem",
      name: label,
      item: href ? absoluteUrl(href) : undefined,
      position: index + 1,
    })),
  };
}

export function BreadcrumbJsonLd({ items }: { items: Crumb[] }) {
  return <JsonLd items={[breadcrumbList(items)]} />;
}
