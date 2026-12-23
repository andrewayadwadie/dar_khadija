"use client";

import type { Locale } from "@dar-khadija/i18n";
import { Alert, Button, PhoneField } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import type { CodeSent } from "@/lib/auth/signInSteps";
import { isRefusal, useRefusalText } from "./useRefusalText";
import { useSendCode } from "./useSendCode";

export function PhoneStep({
  locale,
  phone: typed,
  notice,
  onSent,
}: {
  locale: Locale;
  phone: string;
  /** Why she is back at the first step. */
  notice?: string;
  onSent: (sent: CodeSent) => void;
}) {
  const t = useTranslations("storefront.login.phone");
  const refusalText = useRefusalText(locale);
  const [phone, setPhone] = useState(typed);
  const field = useRef<HTMLInputElement>(null);
  const { send, isPending, error } = useSendCode(locale);
  const isPhoneWrong = isRefusal(error, "PHONE_INVALID", "PHONE_NOT_EGYPTIAN");

  return (
    <>
      <p className="text-body text-ink-muted">{t("lead")}</p>
      {error && !isPhoneWrong ? (
        <Alert tone="danger">{refusalText(error)}</Alert>
      ) : (
        !error && notice && <Alert tone="danger">{notice}</Alert>
      )}
      <form
        method="post" // Without JavaScript the number must not end up in the address.
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          send(phone, { onSent, onRefused: () => field.current?.focus() });
        }}
        className="grid gap-5"
      >
        <PhoneField
          ref={field}
          label={t("label")}
          error={isPhoneWrong ? refusalText(error) : undefined}
          value={phone}
          onChange={setPhone}
          required
        />
        <Button type="submit" size="lg" block loading={isPending}>
          {t("send")}
        </Button>
      </form>
    </>
  );
}
