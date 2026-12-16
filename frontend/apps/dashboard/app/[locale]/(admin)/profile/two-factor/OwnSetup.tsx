"use client";

import { Skeleton } from "@dar-khadija/ui";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { LoadError } from "@/components/PageGuard";
import { TwoFactorSetup } from "@/components/TwoFactorSetup";
import { usePermissions } from "@/lib/auth/use-permissions";
import { useRefresh } from "@/lib/use-refresh";

export function OwnSetup() {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const router = useRouter();
  const refresh = useRefresh();
  const { admin, isError, retry } = usePermissions();

  if (isError) return <LoadError onRetry={retry} />;
  if (!admin) return <Skeleton className="h-96 rounded-lg!" />;

  return (
    <TwoFactorSetup
      email={admin.email}
      breadcrumbs={[
        { label: t("profile.title"), href: `/${locale}/profile` },
        { label: t("twoFactor.name") },
      ]}
      onLater={() => router.push(`/${locale}/profile`)}
      onTurnedOn={() => {
        refresh.me();
        refresh.admins();
      }}
      onFinish={() => router.push(`/${locale}`)}
    />
  );
}
