import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { routing } from "./routing";
import type { Messages } from "./types";

/** next-intl loads this through the plugin in each app's next.config.ts. */
export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  const { default: messages } = (await import(`./messages/${locale}.json`)) as {
    default: Messages;
  };

  return { locale, messages, timeZone: "Africa/Cairo" };
});
