"use client";

import { Alert } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { createContext, type ReactNode, use } from "react";
import { type Permission, usePermissions } from "@/lib/auth/use-permissions";

/** Without a provider everything can be edited, as in the screens' own tests. */
const ReadOnlyContext = createContext(false);

/** True for an admin who may look at this part of the dashboard but not change it. */
export const useReadOnly = () => use(ReadOnlyContext);

/** Where the notice's title and text are; each part says who can change it. */
export type ReadOnlyNotice = "dashboard.store.readOnly" | "dashboard.catalog.readOnly";

/**
 * Decides once for a whole part of the dashboard whether it can be changed, and says why it cannot. It only
 * decides what to show: the API refuses the writes itself.
 */
export function WriteAccess({
  permission,
  notice,
  children,
}: {
  permission: Permission;
  notice: ReadOnlyNotice;
  children: ReactNode;
}) {
  const t = useTranslations(notice);
  const { admin, can } = usePermissions();
  // PageGuard has waited for the admin; until then nothing here is shown.
  const isReadOnly = admin !== undefined && !can(permission);

  return (
    <ReadOnlyContext value={isReadOnly}>
      {isReadOnly && (
        <Alert tone="info" title={t("title")}>
          {t("text")}
        </Alert>
      )}
      {children}
    </ReadOnlyContext>
  );
}

/** Provides the context in a test without signing in. */
export function ReadOnlyForTests({ children }: { children: ReactNode }) {
  return <ReadOnlyContext value>{children}</ReadOnlyContext>;
}
