"use client";

import { Avatar, IconButton, Skeleton } from "@dar-khadija/ui";
import { LogOut } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePermissions } from "@/lib/auth/use-permissions";
import { managementSections, type Section, storeSections } from "@/lib/navigation";
import { useSignOut } from "@/lib/auth/use-sign-out";
import { Brand } from "./Brand";
import { SidebarLink } from "./SidebarLink";

/** The sections that the admin may open. Beside the page, or inside MenuDrawer on small screens. */
export function Sidebar() {
  const t = useTranslations("dashboard");
  const { admin, can } = usePermissions();
  const { signOut, pending } = useSignOut();
  const allowed = (sections: Section[]) => sections.filter(({ permission }) => can(permission));
  const management = allowed(managementSections);

  return (
    <div className="flex min-h-full flex-col gap-4 px-4 pt-5 pb-5">
      <div className="px-2">
        <Brand withStoreName />
      </div>
      <nav aria-label={t("name")} aria-busy={!admin} className="flex-1">
        {admin ? (
          <>
            <Links sections={allowed(storeSections)} />
            {management.length > 0 && (
              <>
                <h2 className="px-3 pt-4 pb-2 text-caption text-ink-muted">
                  {t("nav.management")}
                </h2>
                <Links sections={management} />
              </>
            )}
          </>
        ) : (
          <div aria-hidden className="grid gap-1">
            {storeSections.map(({ key }) => (
              <div key={key} className="flex h-11 items-center px-3">
                <Skeleton className="h-5 w-3/4" />
              </div>
            ))}
          </div>
        )}
      </nav>
      <div className="flex h-15 items-center gap-2.5 border-t border-line pt-4">
        {admin ? (
          <>
            <Avatar name={admin.fullName} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-label text-ink">{admin.fullName}</p>
              <p className="text-caption text-ink-muted">{t(`roles.${admin.role}`)}</p>
            </div>
            <IconButton
              icon={LogOut}
              size="sm"
              variant="outline"
              label={t("account.signOut")}
              disabled={pending}
              onClick={() => signOut()}
              className="border-line! rtl:[&_svg]:-scale-x-100"
            />
          </>
        ) : (
          <Skeleton className="h-9 flex-1" />
        )}
      </div>
    </div>
  );
}

function Links({ sections }: { sections: Section[] }) {
  return (
    <ul className="grid gap-1">
      {sections.map((section) => (
        <li key={section.key}>
          <SidebarLink section={section} />
        </li>
      ))}
    </ul>
  );
}
