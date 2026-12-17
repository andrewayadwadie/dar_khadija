"use client";

import { formatPhone } from "@dar-khadija/i18n";
import { Clock, MapPin, Phone } from "lucide-react";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import logoMark from "../../brand/logo-mark-transparent.png";
import { type Locale, useLocale } from "../locale/LocaleProvider";
import { Icon, type IconProps } from "./Icon";
import { LanguageSwitch } from "./LanguageSwitch";
import { SocialIcon, type SocialPlatform, useSocialName } from "./SocialIcon";
import { ThemeToggle } from "./ThemeToggle";
import { whatsAppLink } from "./WhatsAppButton";

/** Whatever is empty leaves no gap. */
export interface FooterContact {
  /** The primary WhatsApp number, as "+201012345678". */
  whatsApp?: string | null;
  phones?: { label: string; number: string }[];
  address?: string | null;
  mapUrl?: string | null;
  workingHours?: string | null;
}

interface FooterColumn {
  title: string;
  links: { label: string; href: string }[];
}

export interface FooterProps {
  columns: FooterColumn[];
  contact?: FooterContact;
  social?: { platform: SocialPlatform; url: string }[];
  logoSrc?: string | StaticImageData;
  brandName?: string;
  tagline?: string;
  legal?: ReactNode;
  /** Language and theme. */
  settings?: boolean;
  locale?: Locale;
}

const heading = "font-display text-title leading-6.5 font-semibold text-on-inverse-accent";

export function Footer({
  columns,
  contact,
  social = [],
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
      <div className="mx-auto grid max-w-max gap-8 px-5 pt-10 pb-8 md:grid-cols-3 md:px-6 md:pt-16 lg:flex lg:justify-between lg:pb-12">
        <div className="grid content-start justify-items-start gap-4 md:col-span-full lg:max-w-64">
          <div className="flex items-center gap-3">
            {/* The mark is burgundy and sage, so it needs the light tile in both themes. */}
            <span className="grid h-17 w-13 place-items-center rounded-md bg-logo-tile">
              <Image src={logoSrc} alt="" width={46} height={64} className="h-12 w-auto" />
            </span>
            <strong className="font-display text-heading-2 font-bold">
              {brandName ?? t("brandName")}
            </strong>
          </div>
          <p className="text-body opacity-85">{tagline ?? t("slogan")}</p>
          <SocialLinks links={social} locale={locale} />
        </div>

        {/* On a phone the same links fold away below the contact details. */}
        {columns.map((column) => (
          <div key={column.title} className="hidden md:block">
            <h2 className={`mb-3 ${heading}`}>{column.title}</h2>
            <ColumnLinks column={column} />
          </div>
        ))}

        <ContactDetails contact={contact} locale={locale} />

        <div className="border-b border-on-inverse/22 md:hidden">
          {columns.map((column, index) => (
            <details
              key={column.title}
              open={index === 0}
              className="group/column border-t border-on-inverse/22"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between py-3.5 [&::-webkit-details-marker]:hidden">
                <h2 className={heading}>{column.title}</h2>
                <Icon
                  name="chevron-down"
                  className="text-on-inverse-accent transition-transform group-open/column:rotate-180 motion-reduce:transition-none"
                />
              </summary>
              <ColumnLinks column={column} className="pb-4" />
            </details>
          ))}
        </div>
      </div>

      {(legal || settings) && (
        // Room at the end of the page, so that the floating WhatsApp button covers nothing.
        <div className="mx-auto max-w-max px-5 pb-24 md:px-6 md:pb-8">
          <div className="flex flex-wrap items-center gap-x-8 gap-y-3 pt-4 md:border-t md:border-on-inverse/22 md:pe-56">
            {legal && <p className="text-body-sm opacity-85">{legal}</p>}
            {settings && (
              <div className="flex items-center gap-2">
                <LanguageSwitch
                  variant="compact"
                  locale={locale}
                  className="text-on-inverse! hover:bg-on-inverse/12!"
                />
                <ThemeToggle locale={locale} className="text-on-inverse! hover:bg-on-inverse/12!" />
              </div>
            )}
          </div>
        </div>
      )}
    </footer>
  );
}

function ColumnLinks({ column, className = "" }: { column: FooterColumn; className?: string }) {
  return (
    <ul className={`grid gap-2 text-label font-normal ${className}`}>
      {column.links.map((link) => (
        <li key={link.label}>
          <Link href={link.href} prefetch={false} className="inline-block py-0.5 hover:underline">
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function SocialLinks({
  links,
  locale,
}: {
  links: NonNullable<FooterProps["social"]>;
  locale?: Locale;
}) {
  const nameOf = useSocialName(locale);
  if (links.length === 0) return null;

  return (
    <ul className="flex flex-wrap gap-2.5">
      {links.map(({ platform, url }) => (
        // A store may have two pages on one platform.
        <li key={url}>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={nameOf(platform)}
            title={nameOf(platform)}
            className="grid size-11 place-items-center rounded-pill border border-on-inverse/30 transition duration-fast hover:bg-on-inverse/12"
          >
            <SocialIcon platform={platform} size={22} />
          </a>
        </li>
      ))}
    </ul>
  );
}

function ContactDetails({ contact, locale }: { contact?: FooterContact; locale?: Locale }) {
  const { t } = useLocale(locale);
  const { whatsApp, address, mapUrl, workingHours } = contact ?? {};
  // The WhatsApp line already shows this one.
  const phones = contact?.phones?.filter(({ number }) => number !== whatsApp) ?? [];
  if (!whatsApp && !phones.length && !address && !mapUrl && !workingHours) return null;

  const map = mapUrl && (
    <a href={mapUrl} target="_blank" rel="noopener noreferrer" className="underline">
      {t("openMap")}
    </a>
  );

  return (
    <div className="md:col-span-full lg:max-w-80">
      <h2 className={`mb-3 ${heading}`}>{t("contact")}</h2>
      <ul className="grid gap-4 text-label font-normal">
        {whatsApp && (
          <ContactLine icon="whatsapp">
            <NumberLink label={t("whatsApp")} number={whatsApp} href={whatsAppLink(whatsApp)} />
          </ContactLine>
        )}
        {phones.length > 0 && (
          <ContactLine icon={Phone}>
            {phones.map(({ label, number }) => (
              <NumberLink key={number} label={label} number={number} href={`tel:${number}`} />
            ))}
          </ContactLine>
        )}
        {(address || map) && (
          <ContactLine icon={MapPin}>
            <span>
              {address}
              {address && map && " • "}
              {map}
            </span>
          </ContactLine>
        )}
        {workingHours && <ContactLine icon={Clock}>{workingHours}</ContactLine>}
      </ul>
    </div>
  );
}

function ContactLine({ icon, children }: { icon: IconProps["name"]; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <Icon name={icon} size={18} className="mt-0.5 text-on-inverse-accent" />
      <div className="grid min-w-0 gap-1.5 wrap-break-word">{children}</div>
    </li>
  );
}

function NumberLink({ label, number, href }: { label: string; number: string; href: string }) {
  const chat = !href.startsWith("tel:");

  return (
    <span>
      {label}:{" "}
      <a
        href={href}
        dir="ltr"
        {...(chat && { target: "_blank", rel: "noopener noreferrer" })}
        className={`inline-block ${chat ? "underline" : "hover:underline"}`}
      >
        {formatPhone(number)}
      </a>
    </span>
  );
}
