/** In the order of the design. Most arrive with later phases; until then their links open the 404 page. */
export const tabs = [
  { key: "contact", path: "/contact" },
  { key: "pages", path: "/pages" },
  { key: "shipping", path: "/shipping" },
  { key: "announcement", path: "/announcement" },
  { key: "homeSections", path: "/home-sections" },
  { key: "seo", path: "/seo" },
] as const;
