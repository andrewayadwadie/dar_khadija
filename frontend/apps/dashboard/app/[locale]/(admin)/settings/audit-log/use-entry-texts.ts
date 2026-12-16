"use client";

import type { components } from "@dar-khadija/api-client";
import { useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";

export type Entry = components["schemas"]["AuditEntry"];

/** Words for the names in an entry. A name without a translation is shown as it is. */
export function useEntryTexts() {
  const t = useTranslations("dashboard");
  const { num } = useLocale();

  function translated(key: string, name: string) {
    const path = `${key}.${name}` as Parameters<typeof t>[0];
    return t.has(path) ? t(path) : name;
  }

  return {
    action: (name: string) => translated("audit.actions", name),
    entity: (name: string) => translated("audit.entities", name),
    field: (name: string) => translated("audit.fields", name),
    value(field: string, value: unknown) {
      if (value === null || value === undefined || value === "") return t("common.none");
      if (field === "isActive") return t(value ? "admins.active" : "admins.suspended");
      if (typeof value === "boolean") return t(value ? "common.yes" : "common.no");
      if (typeof value === "number") return num(value);
      const text = typeof value === "string" ? value : JSON.stringify(value);
      if (field === "role") return translated("roles", text);
      if (field === "preferredTheme") return translated("profile", text);
      if (field === "preferredLocale") return { ar: "العربية", en: "English" }[text] ?? text;
      return text;
    },
  };
}
