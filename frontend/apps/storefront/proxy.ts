import { createLocaleProxy } from "@dar-khadija/i18n/routing";

export const proxy = createLocaleProxy("dk-locale");

export const config = {
  // Every page, but not Next.js's own files, and not /api, which has no language.
  matcher: ["/((?!_next/|api/).*)"],
};
