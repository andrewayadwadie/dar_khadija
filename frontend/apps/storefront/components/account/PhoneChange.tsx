"use client";

import { useApi } from "@dar-khadija/api-client";
import { formatPhone, type Locale } from "@dar-khadija/i18n";
import { Alert, Button } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { type CodeSent, codeSentTo, restoreCode, saveCode } from "@/lib/auth/signInSteps";
import { useKeepProfile } from "@/lib/auth/useProfile";
import { CodeStep } from "../login/CodeStep";
import { PhoneForm } from "../login/PhoneForm";
import { isRefusal } from "../login/useRefusalText";
import { AccountCard } from "./AccountCard";

/** She signs in with her phone, so a new one is proven with a code before it takes the place of the old one. */
export function PhoneChange({ locale, phone }: { locale: Locale; phone: string }) {
  const t = useTranslations("storefront.account");
  const [sent, setSent] = useState(() => restoreCode("phone"));
  /** The number she is typing, once she has asked for the change. */
  const [typed, setTyped] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [isChanged, setIsChanged] = useState(false);
  const keep = useKeepProfile();
  const send = useApi().useMutation("post", "/api/v1/me/phone/code");
  const confirm = useApi().useMutation("post", "/api/v1/me/phone");

  function goToCode(next?: CodeSent) {
    saveCode("phone", next);
    setSent(next);
    setNotice(undefined);
  }

  function goToPhone(value?: string) {
    goToCode();
    setTyped(value);
    setIsChanged(false);
  }

  const sendTo = async (newPhone: string) =>
    codeSentTo(newPhone, await send.mutateAsync({ body: { newPhone } }));

  async function check({ phone: newPhone, challengeId }: CodeSent, code: string) {
    try {
      await keep(await confirm.mutateAsync({ body: { challengeId, code } }));
      goToPhone();
      setIsChanged(true);
    } catch (refusal) {
      if (!isRefusal(refusal, "PHONE_TAKEN")) throw refusal;
      goToPhone(newPhone);
      setNotice(t("phone.taken"));
    }
  }

  return (
    <AccountCard
      title={t("phone.title")}
      step={sent ? "code" : typed === undefined ? "number" : "phone"}
    >
      {sent ? (
        <CodeStep
          locale={locale}
          sent={sent}
          check={(code) => check(sent, code)}
          sendAgain={() => sendTo(sent.phone)}
          onSent={goToCode}
          onChangePhone={() => goToPhone(sent.phone)}
          isInCard
        />
      ) : typed === undefined ? (
        <>
          {isChanged && <Alert tone="success">{t("phone.changed")}</Alert>}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <bdi dir="ltr" className="text-body text-ink">
              {formatPhone(phone)}
            </bdi>
            <Button variant="outline" onClick={() => goToPhone("")}>
              {t("phone.change")}
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-body text-ink-muted">{t("phone.lead")}</p>
          <PhoneForm
            locale={locale}
            label={t("phone.label")}
            phone={typed}
            notice={notice}
            ownNumber={t("phone.same")}
            send={sendTo}
            onSent={goToCode}
          >
            {(isSending) => (
              <div className="flex flex-wrap gap-3">
                <Button type="submit" variant="secondary" loading={isSending}>
                  {t("phone.send")}
                </Button>
                <Button variant="ghost" onClick={() => goToPhone()}>
                  {t("cancel")}
                </Button>
              </div>
            )}
          </PhoneForm>
        </>
      )}
    </AccountCard>
  );
}
