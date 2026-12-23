"use client";

import type { Locale } from "@dar-khadija/i18n";
import { Button } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { CodeSent } from "@/lib/auth/signInSteps";
import { PhoneForm } from "./PhoneForm";
import { useSendCode } from "./useSendCode";

export function PhoneStep({
  locale,
  ...form
}: {
  locale: Locale;
  phone: string;
  notice?: string;
  onSent: (sent: CodeSent) => void;
}) {
  const t = useTranslations("storefront.login.phone");
  const send = useSendCode(locale);

  return (
    <>
      <p className="text-body text-ink-muted">{t("lead")}</p>
      <PhoneForm {...form} locale={locale} label={t("label")} send={send}>
        {(isSending) => (
          <Button type="submit" size="lg" block loading={isSending}>
            {t("send")}
          </Button>
        )}
      </PhoneForm>
    </>
  );
}
