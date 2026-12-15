import type {} from "next-intl";
import type { Locale } from "./locale";
import type ar from "./messages/ar.json";

export type Messages = typeof ar;

/** Makes next-intl check every message key and language. */
declare module "next-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: Messages;
  }
}
