/** What the address says. The API's names are used, so a link to a filtered page stays readable. */
export interface Filters {
  adminId?: number;
  entityType?: string;
  /** Days in Cairo: "2026-12-14". */
  from?: string;
  to?: string;
  page: number;
}

/** Everything that the dashboard can change so far. Later features add theirs. */
export const entityTypes = [
  "AdminUser",
  "SecuritySettings",
  "SiteSettings",
  "StorePhone",
  "SocialLink",
  "ContentPage",
  "Governorate",
  "HomeSection",
  "Image",
  "Category",
  "Product",
  "ProductVariant",
  "ProductImage",
  "ProductType",
  "AgeGroup",
  "Color",
  "Size",
  "Tag",
  "Material",
  "Occasion",
  "Season",
  "Fit",
  "SizeGuide",
  "PopularSearch",
  "SearchSynonym",
  "Report",
  "Order",
  "Coupon",
  "Review",
  "ContactMessage",
  "Customer",
] as const;

const isDay = (text: string | null) =>
  text !== null && /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text));

const positive = (text: string | null) =>
  text !== null && /^[1-9]\d{0,8}$/.test(text) ? Number(text) : undefined;

/** Anything in the address that is not valid is left out. */
export function readFilters(params: Pick<URLSearchParams, "get">): Filters {
  const day = (name: string) => {
    const text = params.get(name);
    return isDay(text) ? (text ?? undefined) : undefined;
  };

  return {
    adminId: positive(params.get("adminId")),
    entityType: entityTypes.find((type) => type === params.get("entityType")),
    from: day("from"),
    to: day("to"),
    page: positive(params.get("page")) ?? 1,
  };
}

/** The address of the page with these filters. The first page needs no number. */
export function filtersPath(path: string, { page, ...filters }: Filters) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) {
    if (value !== undefined && value !== "") params.set(name, String(value));
  }
  if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `${path}?${params}` : path;
}
