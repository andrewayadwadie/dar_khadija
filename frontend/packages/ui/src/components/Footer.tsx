"use client";

import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import logoMark from "../../brand/logo-mark-transparent.png";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { LanguageSwitch } from "./LanguageSwitch";
import { ThemeToggle } from "./ThemeToggle";

export interface FooterProps {
  columns: { title: string; links: { label: string; href: string }[] }[];
  logoSrc?: string | StaticImageData;
  brandName?: string;
  tagline?: string;
  legal?: ReactNode;
  /** Language and theme. */
  settings?: boolean;
  locale?: Locale;
}

export function Footer({
  columns,
  logoSrc = logoMark,
  brandName,
  tagline,
  legal,
  settings = true,
  locale,
}: FooterProps) {
  const { t } = useLocale(locale);

  return (
    <footer className="bg-surface-inverse text-on-inverse">
      <div className="mx-auto grid max-w-max grid-cols-2 gap-8 px-6 pt-16 pb-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="col-span-full grid justify-items-start gap-2 md:col-span-1">
          <Image src={logoSrc} alt="" width={46} height={64} className="h-16 w-auto" />
          <strong className="font-display text-[22px] leading-8 font-bold">
            {brandName ?? t("brandName")}
          </strong>
          <p className="text-label font-normal">{tagline ?? t("slogan")}</p>
          {settings && (
            <div className="mt-3 flex items-center gap-2">
              <LanguageSwitch
                variant="segmented"
                className="bg-on-inverse/12! [&>a]:text-on-inverse! [&>a[aria-current]]:bg-on-inverse! [&>a[aria-current]]:text-surface-inverse!"
              />
              <ThemeToggle
                variant="outline"
                className="border-on-inverse/45! text-on-inverse! hover:bg-on-inverse/12!"
              />
            </div>
          )}
        </div>
        {columns.map((column) => (
          <div key={column.title}>
            <h2 className="mb-3 font-display text-title leading-6.5 font-semibold">
              {column.title}
            </h2>
            <ul className="grid gap-2 text-label font-normal">
              {column.links.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    prefetch={false}
                    className="inline-block py-0.5 hover:underline"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {legal && (
        <div className="mx-auto max-w-max px-6 pb-6 text-body-sm">
          <div className="border-t border-on-inverse/22 pt-4">{legal}</div>
        </div>
      )}
    </footer>
  );
}
