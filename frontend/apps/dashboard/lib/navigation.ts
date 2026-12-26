import { isLocale } from "@dar-khadija/i18n";
import type { IconProps } from "@dar-khadija/ui";
import {
  ChartColumn,
  History,
  LayoutDashboard,
  Mail,
  PackageMinus,
  ShieldCheck,
  SlidersHorizontal,
  SwatchBook,
  Tag,
  Ticket,
  TrendingUp,
  Users,
} from "lucide-react";
import type { Permission } from "./auth/use-permissions";

export interface Section {
  key:
    | "overview"
    | "orders"
    | "products"
    | "categories"
    | "bestSellers"
    | "lookups"
    | "lowStock"
    | "search"
    | "coupons"
    | "reports"
    | "reviews"
    | "customers"
    | "messages"
    | "settings"
    | "admins"
    | "auditLog";
  path: string;
  icon: IconProps["name"];
  permission: Permission;
  /** Without it the link says that the section is view only. */
  write?: Permission;
}

/** Most pages arrive with later features; until then their links open the 404 page. */
export const storeSections: Section[] = [
  { key: "overview", path: "", icon: LayoutDashboard, permission: "overview.read" },
  { key: "orders", path: "/orders", icon: "bag", permission: "orders.read" },
  {
    key: "products",
    path: "/catalog/products",
    icon: "hanger",
    permission: "catalog.read",
    write: "catalog.write",
  },
  {
    key: "categories",
    path: "/catalog/categories",
    icon: Tag,
    permission: "catalog.read",
    write: "catalog.write",
  },
  {
    key: "bestSellers",
    path: "/catalog/best-sellers",
    icon: TrendingUp,
    permission: "catalog.read",
    write: "catalog.write",
  },
  {
    key: "lookups",
    path: "/catalog/lookups",
    icon: SwatchBook,
    permission: "catalog.read",
    write: "catalog.write",
  },
  {
    key: "lowStock",
    path: "/catalog/stock/low",
    icon: PackageMinus,
    permission: "catalog.read",
    write: "catalog.write",
  },
  {
    key: "search",
    path: "/insights/search",
    icon: "search",
    permission: "catalog.read",
    write: "catalog.write",
  },
  { key: "coupons", path: "/coupons", icon: Ticket, permission: "coupons.read" },
  { key: "reports", path: "/reports", icon: ChartColumn, permission: "reports.read" },
  { key: "reviews", path: "/reviews", icon: "star", permission: "reviews.read" },
  { key: "customers", path: "/customers", icon: Users, permission: "customers.read" },
  { key: "messages", path: "/messages", icon: Mail, permission: "messages.read" },
];

export const managementSections: Section[] = [
  {
    key: "settings",
    path: "/settings/store",
    icon: SlidersHorizontal,
    permission: "settings.read",
    write: "settings.write",
  },
  { key: "admins", path: "/settings/admins", icon: ShieldCheck, permission: "admins.manage" },
  { key: "auditLog", path: "/settings/audit-log", icon: History, permission: "audit.read" },
];

const sections = [...storeSections, ...managementSections];

const isWithin = (path: string, section: string) =>
  path === section || path.startsWith(`${section}/`);

/** An address without its language: "/ar/orders/5" is "/orders/5". */
export function pathWithoutLocale(pathname: string) {
  const [, first, ...rest] = pathname.split("/");
  return isLocale(first) ? `/${rest.join("/")}` : pathname;
}

/** The section that a page belongs to. The profile and unknown pages belong to none. */
export function sectionOf(pathname: string) {
  const path = pathWithoutLocale(pathname);
  if (path === "/") return sections[0];
  return sections.find((section) => section.path && isWithin(path, section.path));
}
