"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { cx } from "../cx";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { desktopLink, MenuLink, type NavLink } from "./header-links";
import { Icon } from "./Icon";

interface CategoryMenuProps {
  links: NavLink[];
  homeHref: string;
  locale?: Locale;
  onOpenChange?: (open: boolean) => void;
}

function FittedLabel({ label, toggle }: { label: string; toggle?: boolean }) {
  return (
    <span className="flex max-w-32 items-center gap-1">
      <span className="wrap-anywhere">{label}</span>
      {toggle && <Icon name="chevron-down" size={14} />}
    </span>
  );
}

function CategoryPanel({
  id,
  triggerId,
  children,
}: {
  id: string;
  triggerId: string;
  children: React.ReactNode;
}) {
  return (
    <div
      id={id}
      role="region"
      aria-labelledby={triggerId}
      className="absolute inset-x-0 top-full group-data-[scroll=compact]/header:-translate-y-1 z-10 max-h-[70dvh] overflow-auto rounded-b-xl border border-line bg-surface-raised px-6 py-5 shadow-lg"
    >
      {children}
    </div>
  );
}

export function CategoryMenu({ links, homeHref, locale, onOpenChange }: CategoryMenuProps) {
  const { t } = useLocale(locale);
  const id = useId();
  const nav = useRef<HTMLElement>(null);
  const ruler = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState<number | null>(null);
  const [menu, setMenu] = useState<{ key: string; pinned: boolean }>();
  const categories = links.filter((link) => link.category);
  const overflow = categories.slice(visible ?? 0);
  const hidden = new Set(overflow.map((link) => link.href));
  const active =
    menu && (menu.key === "more" ? overflow.length > 0 : !hidden.has(menu.key))
      ? menu.key
      : undefined;

  useLayoutEffect(() => {
    const container = nav.current;
    const measure = ruler.current;
    if (!container || !measure) return;
    const update = () => {
      const available = container.getBoundingClientRect().width;
      if (!available) {
        setMenu(undefined);
        return;
      }
      const gap = parseFloat(getComputedStyle(measure).columnGap) || 0;
      const widths = Array.from(measure.children, (item) => item.getBoundingClientRect().width);
      const more = widths.pop() ?? 0;
      const full = widths.reduce((sum, width) => sum + width, gap * Math.max(0, links.length - 1));
      if (full <= available) {
        setVisible(links.filter((link) => link.category).length);
        return;
      }
      const fixed = links.reduce(
        (sum, link, i) => sum + (link.category ? 0 : (widths[i] ?? 0) + gap),
        more,
      );
      let used = fixed;
      let fits = 0;
      for (const [index, link] of links.entries()) {
        if (!link.category) continue;
        used += (widths[index] ?? 0) + gap;
        if (used > available) break;
        fits++;
      }
      setVisible(fits);
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    observer.observe(container);
    observer.observe(measure);
    return () => observer.disconnect();
  }, [links]);

  useEffect(() => onOpenChange?.(Boolean(active)), [active, onOpenChange]);

  useEffect(() => {
    if (!active) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !nav.current?.contains(event.target)) setMenu(undefined);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      nav.current?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')?.focus();
      setMenu(undefined);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [active]);

  const close = () => setMenu(undefined);
  const hover = (key?: string) =>
    setMenu((previous) =>
      previous?.key === key ? previous : key ? { key, pinned: false } : undefined,
    );
  const toggle = (key: string) =>
    setMenu((previous) =>
      previous?.key === key && previous.pinned ? undefined : { key, pinned: true },
    );
  const leave = () =>
    setMenu((previous) =>
      previous?.pinned || nav.current?.contains(document.activeElement) ? previous : undefined,
    );
  const panelLinks = "grid gap-1";
  const panelLink =
    "inline-flex min-h-11 items-center wrap-anywhere hover:text-accent-text hover:underline";
  const trigger = (key: string, label: string, index: number, more = false) => (
    <button
      id={`${id}-trigger-${index}`}
      type="button"
      aria-expanded={active === key}
      aria-controls={active === key ? `${id}-panel-${index}` : undefined}
      aria-label={more ? undefined : `${t("subcategories")} ${label}`}
      onClick={() => toggle(key)}
      className={
        more
          ? cx(desktopLink, "cursor-pointer")
          : "grid size-8 shrink-0 cursor-pointer place-items-center rounded-pill hover:bg-surface-sunken"
      }
    >
      {more ? <FittedLabel label={label} toggle /> : <Icon name="chevron-down" size={14} />}
    </button>
  );

  return (
    <nav
      ref={nav}
      aria-label={t("mainNav")}
      className="hidden h-full min-w-0 flex-1 xl:block"
      onMouseLeave={leave}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none invisible absolute inset-x-0 top-0 h-0 overflow-hidden"
      >
        <div ref={ruler} className="flex w-[max-content] gap-3 font-medium 2xl:gap-5">
          {links.map((link) => (
            <span className="flex items-center" key={link.href}>
              <FittedLabel label={link.label} />
              {!!link.children?.length && <span className="w-8" />}
            </span>
          ))}
          <FittedLabel label={t("moreCategories")} toggle />
        </div>
      </div>
      <ul
        className={cx(
          "flex h-full items-stretch gap-3 2xl:gap-5",
          // Keep the server's fallback from shifting when the links are first fitted.
          visible === null && categories.length > 0 && "[@media(scripting:enabled)]:invisible",
        )}
      >
        {links.map((link, index) => {
          const panelId = `${id}-panel-${index}`;
          const triggerId = `${id}-trigger-${index}`;
          if (hidden.has(link.href)) {
            if (link !== overflow[0]) return null;
            return (
              <li
                className="flex shrink-0 items-center"
                key="more"
                onMouseEnter={() => hover("more")}
              >
                {trigger("more", t("moreCategories"), index, true)}
                {active === "more" && (
                  <CategoryPanel id={panelId} triggerId={triggerId}>
                    <ul className="grid grid-cols-4 gap-6">
                      {overflow.map((category) => (
                        <li key={category.href}>
                          <MenuLink
                            link={category}
                            homeHref={homeHref}
                            className={cx(panelLink, "font-semibold text-ink-heading")}
                            onClick={close}
                          />
                          <ul className={panelLinks}>
                            {category.children?.map((child) => (
                              <li key={child.href}>
                                <MenuLink
                                  link={child}
                                  homeHref={homeHref}
                                  className={panelLink}
                                  onClick={close}
                                />
                              </li>
                            ))}
                          </ul>
                        </li>
                      ))}
                    </ul>
                  </CategoryPanel>
                )}
              </li>
            );
          }

          const hasChildren = Boolean(link.children?.length);
          return (
            <li
              className="flex shrink-0 items-center"
              key={link.href}
              onMouseEnter={() => hover(hasChildren ? link.href : undefined)}
            >
              <MenuLink
                link={link}
                homeHref={homeHref}
                className={cx(desktopLink, "max-w-32")}
                onClick={close}
              />
              {hasChildren && trigger(link.href, link.label, index)}
              {hasChildren && active === link.href && (
                <CategoryPanel id={panelId} triggerId={triggerId}>
                  <MenuLink
                    link={{ ...link, label: `${t("shopAllCategory")} ${link.label}` }}
                    homeHref={homeHref}
                    className={cx(panelLink, "font-semibold text-ink-heading")}
                    onClick={close}
                  />
                  <ul className="grid grid-cols-4 gap-x-6">
                    {link.children?.map((child) => (
                      <li key={child.href}>
                        <MenuLink
                          link={child}
                          homeHref={homeHref}
                          className={panelLink}
                          onClick={close}
                        />
                      </li>
                    ))}
                  </ul>
                </CategoryPanel>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
