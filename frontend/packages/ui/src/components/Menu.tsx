"use client";

import Link from "next/link";
import { type ReactNode, useId } from "react";
import { cx } from "../cx";
import { Icon, type IconProps } from "./Icon";

export interface MenuItem {
  label: string;
  icon?: IconProps["name"];
  onSelect?: () => void;
  /** Makes it a link. */
  href?: string;
  tone?: "danger";
}

export interface MenuProps {
  /** What the button shows. */
  trigger: ReactNode;
  /** Read out instead of the trigger, for a button with only an icon. */
  label?: string;
  items: MenuItem[];
  className?: string;
}

/**
 * A button that opens a short list of actions. The browser places the list over everything else,
 * closes it with Escape or a click outside, and gives the focus back.
 */
export function Menu({ trigger, label, items, className }: MenuProps) {
  const id = `menu-${useId().replace(/\W/g, "")}`;

  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        aria-label={label}
        title={label}
        style={{ anchorName: `--${id}` }}
        className={className}
      >
        {trigger}
      </button>
      <div
        id={id}
        popover="auto"
        style={{ positionAnchor: `--${id}` }}
        onClick={(event) => {
          if ((event.target as Element).closest("a, button")) event.currentTarget.hidePopover();
        }}
        className="inset-auto m-0 my-2 min-w-48 rounded-md border border-line bg-surface-raised p-1.5 text-ink opacity-0 shadow-md transition-[opacity,display,overlay] transition-discrete duration-fast [position-area:block-end_span-inline-start] [position-try-fallbacks:flip-block] open:opacity-100 starting:open:opacity-0"
      >
        <ul className="grid gap-0.5">
          {items.map((item) => (
            <li key={item.label}>
              <MenuEntry {...item} />
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

function MenuEntry({ label, icon, onSelect, href, tone }: MenuItem) {
  const classes = cx(
    "flex w-full items-center gap-2.5 rounded-sm px-3 py-2.25 text-start text-label whitespace-nowrap hover:bg-surface-sunken",
    tone === "danger" ? "text-danger" : "text-ink",
  );
  const content = (
    <>
      {icon && <Icon name={icon} size={18} />}
      {label}
    </>
  );

  return href ? (
    <Link href={href} prefetch={false} className={classes}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onSelect} className={classes}>
      {content}
    </button>
  );
}
