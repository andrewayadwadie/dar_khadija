import type { components } from "@dar-khadija/api-client";
import type { useTranslations } from "next-intl";
import { fromCairoInput, toCairoInput } from "@/lib/cairo-time";
import { isSiteLink } from "@/lib/site-link";
import { z } from "@/lib/zod";

type Schemas = components["schemas"];
export type AdminSettings = Schemas["AdminSettings"];
type T = ReturnType<typeof useTranslations<"dashboard.store">>;

/** The limits of the API. */
export const ANNOUNCEMENT_MAX = { text: 200 } as const;

export interface AnnouncementValues {
  textAr: string;
  textEn: string;
  /** Where the bar leads, if anywhere. */
  link: string;
  isActive: boolean;
  /** Cairo's wall clock, as a datetime-local field holds it, or empty. */
  startsAt: string;
  endsAt: string;
}

export function announcementSchema(t: T, num: (value: number) => string) {
  const text = (max: number) =>
    z
      .string()
      .trim()
      .max(max, t("tooLong", { max: num(max) }));

  return z
    .object({
      textAr: text(ANNOUNCEMENT_MAX.text),
      textEn: text(ANNOUNCEMENT_MAX.text),
      link: z.string().trim(),
      isActive: z.boolean(),
      startsAt: z.string(),
      endsAt: z.string(),
    })
    .superRefine((values, context) => {
      const say = (path: keyof AnnouncementValues, message: string) =>
        context.addIssue({ code: "custom", path: [path], message });

      // An inactive bar may be half written, as in the API.
      if (values.isActive) {
        if (!values.textAr) say("textAr", t("announcement.textRequired"));
        if (!values.textEn) say("textEn", t("announcement.textRequired"));
      }
      if (values.link && !isSiteLink(values.link)) say("link", t("announcement.linkInvalid"));
      // The same format on both sides, so the text compares as the time does.
      if (values.startsAt && values.endsAt && values.endsAt <= values.startsAt)
        say("endsAt", t("announcement.endBeforeStart"));
    });
}

export const toValues = ({ announcement }: AdminSettings): AnnouncementValues => ({
  textAr: announcement.textAr ?? "",
  textEn: announcement.textEn ?? "",
  link: announcement.link ?? "",
  isActive: announcement.isActive,
  startsAt: toCairoInput(announcement.startsAt),
  endsAt: toCairoInput(announcement.endsAt),
});

export const toRequest = (
  values: AnnouncementValues,
  version: number,
): Schemas["UpdateAnnouncement"] => ({
  textAr: values.textAr.trim() || null,
  textEn: values.textEn.trim() || null,
  link: values.link.trim() || null,
  isActive: values.isActive,
  startsAt: fromCairoInput(values.startsAt),
  endsAt: fromCairoInput(values.endsAt),
  version,
});
