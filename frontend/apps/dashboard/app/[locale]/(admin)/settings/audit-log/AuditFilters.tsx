"use client";

import type { components } from "@dar-khadija/api-client";
import { Button, Select, TextField } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import type { SubmitEvent } from "react";
import { entityTypes, type Filters, filtersPath, readFilters } from "./filters";
import { useEntryTexts } from "./use-entry-texts";

type Admin = components["schemas"]["AdminDetails"];

/** Applying them changes the address, so a filtered log can be reloaded, sent and gone back to. */
export function AuditFilters({
  filters,
  admins,
}: {
  filters: Filters;
  admins: Admin[] | undefined;
}) {
  const t = useTranslations("dashboard.audit");
  const texts = useEntryTexts();
  const router = useRouter();
  const path = usePathname();
  const all = { value: "", label: t("all") };

  function apply(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const chosen = readFilters({ get: (name) => fields.get(name) as string | null });
    router.push(filtersPath(path, chosen));
  }

  return (
    <form
      aria-label={t("filters")}
      onSubmit={apply}
      className="grid gap-4 rounded-lg bg-surface-sunken p-5 lg:p-6"
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Select
          name="adminId"
          label={t("admin")}
          defaultValue={filters.adminId ?? ""}
          options={[
            all,
            ...(admins ?? []).map(({ id, fullName }) => ({ value: String(id), label: fullName })),
          ]}
        />
        <Select
          name="entityType"
          label={t("entityType")}
          defaultValue={filters.entityType ?? ""}
          options={[
            all,
            ...entityTypes.map((type) => ({ value: type, label: texts.entity(type) })),
          ]}
        />
        <TextField name="from" type="date" label={t("from")} defaultValue={filters.from} />
        <TextField name="to" type="date" label={t("to")} defaultValue={filters.to} />
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="secondary">
          {t("apply")}
        </Button>
        <Button variant="ghost" href={path}>
          {t("clear")}
        </Button>
      </div>
    </form>
  );
}
