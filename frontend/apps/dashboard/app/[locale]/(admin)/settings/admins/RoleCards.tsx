import { Skeleton, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { RoleBadge, roles } from "@/components/RoleBadge";
import type { Admin } from "./admin";

const texts = { Owner: "ownerText", Manager: "managerText", OrdersStaff: "staffText" } as const;

/** What each role may do, and how many have it. */
export function RoleCards({ admins }: { admins: Admin[] | undefined }) {
  const t = useTranslations("dashboard.admins");
  const { num } = useLocale();

  return (
    <ul className="grid gap-4 md:grid-cols-3">
      {roles.map((role) => {
        const count = admins?.filter((admin) => admin.role === role).length;
        return (
          <li
            key={role}
            className="grid content-start gap-2 rounded-lg border border-line bg-surface-raised p-5"
          >
            <div className="flex h-7 items-center justify-between gap-3">
              <RoleBadge role={role} />
              {count === undefined ? (
                <Skeleton className="size-6" />
              ) : (
                <span className="text-title-lg text-ink">
                  <span aria-hidden>{num(count)}</span>
                  <span className="sr-only">{t("roleCount", { count, shown: num(count) })}</span>
                </span>
              )}
            </div>
            <p className="text-body-sm text-ink-muted">{t(texts[role])}</p>
          </li>
        );
      })}
    </ul>
  );
}
