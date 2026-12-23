"use client";

import { ApiError } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { Alert, Button, Skeleton } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useProfile } from "@/lib/auth/useProfile";
import { DeleteAccount } from "./DeleteAccount";
import { PhoneChange } from "./PhoneChange";
import { ProfileForm } from "./ProfileForm";

/** Everything about herself on one page. Only the browser can read it, so the page itself is prebuilt. */
export function ProfileSections({ locale }: { locale: Locale }) {
  const t = useTranslations("storefront.account");
  const { data: profile, error, refetch } = useProfile();

  if (profile)
    return (
      <>
        <ProfileForm locale={locale} profile={profile} />
        <PhoneChange locale={locale} phone={profile.phone} />
        <DeleteAccount locale={locale} phone={profile.phone} />
      </>
    );
  // After a 401 she is already on her way to the sign-in.
  if (error && !(error instanceof ApiError && error.status === 401))
    return (
      <>
        <Alert tone="danger">{t("failed")}</Alert>
        <Button variant="outline" className="justify-self-start" onClick={() => void refetch()}>
          {t("retry")}
        </Button>
      </>
    );
  return (
    <div aria-hidden className="grid gap-5 rounded-lg bg-surface-raised p-5 shadow-sm md:p-8">
      <Skeleton className="h-8 w-1/2" />
      {Array.from({ length: 5 }, (_, index) => (
        <Skeleton key={index} className="h-19" />
      ))}
      <Skeleton className="h-13.5" />
    </div>
  );
}
