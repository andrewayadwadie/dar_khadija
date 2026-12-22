import { isLocale, type Locale } from "./locale";

/** The same page in another language. An address without a language goes to the home page. */
export function switchLocalePath(pathname: string, next: Locale) {
  const [, current, ...rest] = pathname.split("/");
  return isLocale(current) ? ["", next, ...rest].join("/") : `/${next}`;
}
