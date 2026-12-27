"use client";

import { useApi } from "@dar-khadija/api-client";
import { Alert, Button, useLocale } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { usePermissions } from "@/lib/auth/use-permissions";

/** Asked only for someone who may read them. The overview waits for the same answer. */
export function useStoreSettings() {
  const { can } = usePermissions();
  return useApi().useQuery("get", "/api/v1/admin/settings", {}, { enabled: can("settings.read") });
}

/**
 * Without a brand email, messages from shoppers wait in the dashboard and nobody is told. Says nothing while
 * the settings are loading or cannot be read: a warning that may be wrong is worse than none.
 */
export function BrandEmailWarning() {
  const t = useTranslations("dashboard.overview");
  const { can } = usePermissions();
  const { lang } = useLocale();
  const { data: settings } = useStoreSettings();

  if (!settings || settings.contact.brandEmail) return null;

  return (
    <Alert tone="warning" title={t("brandEmailMissing")}>
      <p>{t("brandEmailMissingLead")}</p>
      {can("settings.write") && (
        <Button
          href={`/${lang}/settings/store/contact`}
          variant="secondary"
          size="sm"
          className="mt-3"
        >
          {t("addBrandEmail")}
        </Button>
      )}
    </Alert>
  );
}
