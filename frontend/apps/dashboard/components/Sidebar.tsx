import type { Locale } from "@dar-khadija/i18n";
import { Icon, type IconProps, strings } from "@dar-khadija/ui";
import logoMark from "@dar-khadija/ui/brand/logo-mark-transparent.png";
import {
  ArrowUpDown,
  ChartNoAxesColumn,
  FileText,
  Folder,
  Layers,
  MessageSquare,
  Package,
  PanelsTopLeft,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  Truck,
  Users,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { SidebarLink } from "./SidebarLink";

/** The pages arrive with later features; until then these links open the 404 page. */
const groups = [
  {
    title: "shop",
    links: [
      { key: "orders", path: "/orders", icon: ShoppingBag },
      { key: "products", path: "/products", icon: Package },
      { key: "categories", path: "/categories", icon: Folder },
      { key: "merchandising", path: "/merchandising", icon: ArrowUpDown },
      { key: "inventory", path: "/inventory", icon: Layers },
    ],
  },
  {
    title: "people",
    links: [
      { key: "customers", path: "/customers", icon: Users },
      { key: "reviews", path: "/reviews", icon: "star" },
      { key: "messages", path: "/messages", icon: MessageSquare },
      { key: "promoCodes", path: "/promo-codes", icon: Tag },
    ],
  },
  {
    title: "settings",
    links: [
      { key: "store", path: "/settings/store", icon: Store },
      { key: "shipping", path: "/settings/shipping", icon: Truck },
      { key: "home", path: "/settings/home", icon: PanelsTopLeft },
      { key: "pages", path: "/settings/pages", icon: FileText },
      { key: "admins", path: "/settings/admins", icon: ShieldCheck },
    ],
  },
] as const satisfies {
  title: string;
  links: { key: string; path: string; icon: IconProps["name"] }[];
}[];

/** The brand and the sections. Shown beside the page, or inside MenuDrawer on small screens. */
export async function Sidebar({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: "dashboard" });

  return (
    <nav aria-label={t("name")} className="flex flex-col px-3 py-5">
      <div className="flex items-center gap-3 px-2 pt-1 pb-5">
        <Image src={logoMark} alt="" width={29} height={40} className="h-10 w-10 object-contain" />
        <div className="flex flex-col">
          <span className="text-title text-ink-heading">{strings[locale].brandName}</span>
          <span className="text-caption text-ink-muted">{t("name")}</span>
        </div>
      </div>
      <SidebarLink href={`/${locale}`} includeSubpages={false}>
        <Icon name={ChartNoAxesColumn} size={18} />
        {t("nav.overview")}
      </SidebarLink>
      {groups.map((group) => (
        <div key={group.title}>
          <h2 className="px-3 pt-4 pb-1.5 text-overline text-accent-text">
            {t(`nav.${group.title}`)}
          </h2>
          <ul className="grid gap-0.5">
            {group.links.map((link) => (
              <li key={link.key}>
                <SidebarLink href={`/${locale}${link.path}`}>
                  <Icon name={link.icon} size={18} />
                  {t(`nav.${link.key}`)}
                </SidebarLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
