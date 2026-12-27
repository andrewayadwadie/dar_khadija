import type { components } from "@dar-khadija/api-client";
import { formatPhone } from "@dar-khadija/i18n";
import type { SocialPlatform } from "@dar-khadija/ui";
import type { useTranslations } from "next-intl";
import { mergeFields, mergeRows } from "@/lib/use-settings-form";
import { z } from "@/lib/zod";

type Schemas = components["schemas"];
export type AdminSettings = Schemas["AdminSettings"];
type T = ReturnType<typeof useTranslations<"dashboard.store.contact">>;

/** The limits of the API. */
const MAX = { address: 300, hours: 200, label: 50, url: 2048 };
export const MAX_PHONES = 10;
export const MAX_LINKS = 20;

/** Rows that are not saved yet count down from -1, so they never meet an id of the database. */
let lastNewId = 0;
export const newId = () => --lastNewId;

export interface PhoneRow {
  id: number;
  labelAr: string;
  labelEn: string;
  number: string;
  isWhatsApp: boolean;
  isPrimaryWhatsApp: boolean;
}

export interface LinkRow {
  id: number;
  platform: SocialPlatform;
  url: string;
  isActive: boolean;
}

export interface ContactValues {
  brandEmail: string;
  mapUrl: string;
  addressAr: string;
  addressEn: string;
  workingHoursAr: string;
  workingHoursEn: string;
  phones: PhoneRow[];
  socialLinks: LinkRow[];
  /** The row below the links. An address that is still there when she saves becomes a link too. */
  newLink: { platform: SocialPlatform; url: string };
}

export const emptyPhone = (): PhoneRow => ({
  id: newId(),
  labelAr: "",
  labelEn: "",
  number: "",
  isWhatsApp: false,
  isPrimaryWhatsApp: false,
});

export const emptyLink = (): ContactValues["newLink"] => ({ platform: "Instagram", url: "" });

/** What the API would keep: Latin digits, no separators, and +20 before an Egyptian mobile. */
export function cleanPhone(typed: string) {
  const digits = typed
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .replace(/[\s()\u200e\u200f-]/g, "");
  if (/^01[0125]\d{8}$/.test(digits)) return `+2${digits}`;
  return digits.replace(/^00/, "+");
}

export const isPhone = (typed: string) => /^\+[1-9]\d{7,14}$/.test(cleanPhone(typed));

/** The API checks again, and more strictly. */
export function isWebAddress(typed: string) {
  const address = typed.trim();
  if (!/^https:\/\/[^\s\\/@?#]+([/?#]\S*)?$/i.test(address) || address.includes("\\")) return false;
  return URL.canParse(address) && address.length <= MAX.url;
}

export function contactSchema(t: T, num: (value: number) => string) {
  const text = (max: number) =>
    z
      .string()
      .trim()
      .max(max, t("tooLong", { max: num(max) }));
  const label = text(MAX.label).min(1, t("labelNeeded"));
  const address = z.string().refine(isWebAddress, t("urlInvalid"));
  const optionalAddress = z.string().refine((url) => !url.trim() || isWebAddress(url), {
    error: t("urlInvalid"),
  });

  return z
    .object({
      brandEmail: z.union([z.literal(""), z.string().trim().pipe(z.email())], {
        error: t("emailInvalid"),
      }),
      mapUrl: optionalAddress,
      addressAr: text(MAX.address),
      addressEn: text(MAX.address),
      workingHoursAr: text(MAX.hours),
      workingHoursEn: text(MAX.hours),
      phones: z.array(
        z.object({
          id: z.number(),
          labelAr: label,
          labelEn: label,
          number: z.string().refine(isPhone, t("phoneInvalid")),
          isWhatsApp: z.boolean(),
          isPrimaryWhatsApp: z.boolean(),
        }),
      ),
      socialLinks: z.array(
        z.object({
          id: z.number(),
          platform: z.custom<SocialPlatform>(),
          url: address,
          isActive: z.boolean(),
        }),
      ),
      newLink: z.object({ platform: z.custom<SocialPlatform>(), url: optionalAddress }),
    })
    .superRefine((values, context) => {
      // Shoppers of both languages see these, so one language alone is not enough.
      for (const field of ["address", "workingHours"] as const) {
        const [ar, en] = [values[`${field}Ar`], values[`${field}En`]];
        if (!ar === !en) continue;
        context.addIssue({
          code: "custom",
          path: [ar ? `${field}En` : `${field}Ar`],
          message: t("bothLanguages"),
        });
      }
    });
}

export const toValues = ({ contact, phones, socialLinks }: AdminSettings): ContactValues => ({
  brandEmail: contact.brandEmail ?? "",
  mapUrl: contact.mapUrl ?? "",
  addressAr: contact.addressAr ?? "",
  addressEn: contact.addressEn ?? "",
  workingHoursAr: contact.workingHoursAr ?? "",
  workingHoursEn: contact.workingHoursEn ?? "",
  phones: phones.map(({ id, labelAr, labelEn, number, isWhatsApp, isPrimaryWhatsApp }) => ({
    id,
    labelAr,
    labelEn,
    number: formatPhone(number),
    isWhatsApp,
    isPrimaryWhatsApp,
  })),
  socialLinks: socialLinks.map(({ id, platform, url, isActive }) => ({
    id,
    platform,
    url,
    isActive,
  })),
  newLink: emptyLink(),
});

const savedId = (id: number) => (id > 0 ? id : null);

export function toRequest(values: ContactValues, version: number): Schemas["UpdateContact"] {
  const { newLink, phones, socialLinks, ...details } = values;
  const orNull = (text: string) => text.trim() || null;

  return {
    brandEmail: orNull(details.brandEmail),
    mapUrl: orNull(details.mapUrl),
    addressAr: orNull(details.addressAr),
    addressEn: orNull(details.addressEn),
    workingHoursAr: orNull(details.workingHoursAr),
    workingHoursEn: orNull(details.workingHoursEn),
    phones: phones.map((phone) => ({
      ...phone,
      id: savedId(phone.id),
      number: cleanPhone(phone.number),
    })),
    socialLinks: [
      ...socialLinks.map((link) => ({ ...link, id: savedId(link.id) })),
      ...(newLink.url.trim() ? [{ ...newLink, id: null, isActive: true }] : []),
    ],
    version,
  };
}

const primaryOf = (phones: PhoneRow[]) => phones.find((phone) => phone.isPrimaryWhatsApp);

/** Her changes on top of what someone else saved. */
export function merge(
  base: ContactValues,
  mine: ContactValues,
  latest: ContactValues,
): ContactValues {
  const phones = mergeRows(base.phones, mine.phones, latest.phones, newId);
  // Both may have chosen another primary number. Only one can be it: hers, if she chose.
  const sheChose = primaryOf(mine.phones)?.id !== primaryOf(base.phones)?.id;
  const chosen = primaryOf((sheChose ? mine : latest).phones)?.id;
  const first = phones.find(({ id, isWhatsApp }) => id === chosen && isWhatsApp);

  return {
    ...mergeFields(base, mine, latest),
    phones: phones.map((phone) => ({ ...phone, isPrimaryWhatsApp: phone === first })),
    socialLinks: mergeRows(base.socialLinks, mine.socialLinks, latest.socialLinks, newId),
  };
}

/** What she typed next to what is saved now, only where they differ. */
export function differences(
  mine: ContactValues,
  latest: ContactValues,
  t: T,
  nameOf: (platform: SocialPlatform) => string,
) {
  const primary = (values: ContactValues) => primaryOf(values.phones)?.number ?? "";
  const numbers = (values: ContactValues) =>
    values.phones.map((phone) => `${phone.labelAr}: \u200e${phone.number}\u200e`).join("\n");
  const order = (values: ContactValues) =>
    values.socialLinks.map(({ platform }) => nameOf(platform)).join("، ");
  const links = (values: ContactValues) =>
    [...values.socialLinks]
      .sort((a, b) => a.platform.localeCompare(b.platform) || a.url.localeCompare(b.url))
      .map(({ url, isActive }) => (isActive ? url : `${url} (${t("hidden")})`))
      .join("\n");

  return [
    { field: t("primary"), of: primary, ltr: true },
    { field: t("brandEmail"), of: (values: ContactValues) => values.brandEmail, ltr: true },
    { field: t("mapUrl"), of: (values: ContactValues) => values.mapUrl, ltr: true },
    { field: t("addressAr"), of: (values: ContactValues) => values.addressAr },
    { field: t("addressEn"), of: (values: ContactValues) => values.addressEn, ltr: true },
    { field: t("hoursAr"), of: (values: ContactValues) => values.workingHoursAr },
    { field: t("hoursEn"), of: (values: ContactValues) => values.workingHoursEn, ltr: true },
    { field: t("phones"), of: numbers },
    { field: t("linksOrder"), of: order },
    { field: t("links"), of: links, ltr: true },
  ]
    .map(({ field, of, ltr }) => ({ field, ltr, mine: of(mine), latest: of(latest) }))
    .filter((row) => row.mine !== row.latest);
}
