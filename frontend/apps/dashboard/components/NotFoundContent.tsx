import type { Locale } from "@dar-khadija/i18n";
import { Button } from "@dar-khadija/ui";
import { getTranslations } from "next-intl/server";
import { Card } from "./Card";
import { Page } from "./Page";

export async function NotFoundContent({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: "dashboard.notFound" });

  return (
    <Page title={t("title")}>
      <Card className="items-start">
        <p className="text-overline text-accent-text">{t("code")}</p>
        <p className="text-body-lg text-ink-muted">{t("lead")}</p>
        <Button href={`/${locale}`}>{t("home")}</Button>
      </Card>
    </Page>
  );
}
