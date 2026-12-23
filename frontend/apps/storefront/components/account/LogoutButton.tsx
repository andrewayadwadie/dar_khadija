"use client";

import { useApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { Button, Toast } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { leaveAccount } from "@/lib/auth/leaveAccount";

export function LogoutButton({ locale }: { locale: Locale }) {
  const t = useTranslations("storefront.account");
  const logout = useApi().useMutation("post", "/api/v1/auth/logout", {
    onSuccess: () => leaveAccount(locale),
  });

  return (
    <>
      <Button
        variant="ghost"
        iconStart="logout"
        className="lg:px-4" // In line with the links above it.
        loading={logout.isPending || logout.isSuccess}
        onClick={() => logout.mutate({})}
      >
        {t("logout")}
      </Button>
      <Toast tone="danger" open={logout.isError} onClose={logout.reset}>
        {t("logoutFailed")}
      </Toast>
    </>
  );
}
