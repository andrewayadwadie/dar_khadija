import { createLocaleProxy } from "@dar-khadija/i18n/routing";

export const proxy = createLocaleProxy("dk-admin-locale");

export const config = {
  // Every page, but not Next.js's own files.
  matcher: ["/((?!_next/).*)"],
};
