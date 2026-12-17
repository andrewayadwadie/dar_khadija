"use client";

import { Alert } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { createContext, type ReactNode, use } from "react";
import { usePermissions } from "@/lib/auth/use-permissions";

/** Without a provider the tabs can be edited, as in their own tests. */
const ReadOnlyContext = createContext(false);

/** True for an admin who may look at the settings but not change them, such as a Manager. */
export const useReadOnly = () => use(ReadOnlyContext);

/**
 * Decides once for every tab whether it can be changed, and says why it cannot. It only decides what
 * to show: the API refuses the writes itself.
 */
export function SettingsAccess({ children }: { children: ReactNode }) {
  const t = useTranslations("dashboard.store.readOnly");
  const { admin, can } = usePermissions();
  // PageGuard has waited for the admin; until then nothing here is shown.
  const isReadOnly = admin !== undefined && !can("settings.write");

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
