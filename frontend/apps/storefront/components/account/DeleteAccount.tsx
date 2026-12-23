"use client";

import { useApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { Alert, Button } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { leaveAccount } from "@/lib/auth/leaveAccount";
import { type CodeSent, codeSentTo, restoreCode, saveCode } from "@/lib/auth/signInSteps";
import { CodeStep } from "../login/CodeStep";
import { isRefusal, useRefusalText } from "../login/useRefusalText";
import { AccountCard } from "./AccountCard";

/** Erases the account at once and for good, so it takes a warning, a code and one more press. */
export function DeleteAccount({ locale, phone }: { locale: Locale; phone: string }) {
  const t = useTranslations("storefront.account");
  const refusalText = useRefusalText(locale);
  const [sent, setSent] = useState(() => restoreCode("deletion"));
  const [isWarned, setIsWarned] = useState(false);
  const send = useApi().useMutation("post", "/api/v1/me/deletion/code");
  const remove = useApi().useMutation("post", "/api/v1/me/deletion");

  function goToCode(next?: CodeSent) {
    saveCode("deletion", next);
    setSent(next);
  }

  const sendCode = async () => codeSentTo(phone.replace("+20", ""), await send.mutateAsync({}));

  function stop() {
    goToCode();
    send.reset();
    setIsWarned(false);
  }

  const cancel = (
    <Button variant="ghost" onClick={stop}>
      {t("cancel")}
    </Button>
  );

  /** Said with the refusal: the order has to come to its end first. */
  const ordersLink = (
    <Button variant="outline" className="justify-self-start" href={`/${locale}/account/orders`}>
      {t("orders.order.all")}
    </Button>
  );

  return (
    <AccountCard title={t("deletion.title")} step={sent ? "code" : isWarned ? "warning" : "start"}>
      {!sent && !isWarned ? (
        <>
          <p className="text-body text-ink-muted">{t("deletion.lead")}</p>
          <Button
            variant="outline"
            className="justify-self-start"
            onClick={() => setIsWarned(true)}
          >
            {t("deletion.start")}
          </Button>
        </>
      ) : (
        <Alert tone="danger" title={t("deletion.warningTitle")}>
          {t("deletion.warning")}
        </Alert>
      )}
      {sent ? (
        <>
          <CodeStep
            locale={locale}
            sent={sent}
            check={async (code) => {
              await remove.mutateAsync({ body: { challengeId: sent.challengeId, code } });
              leaveAccount(locale);
            }}
            sendAgain={sendCode}
            onSent={goToCode}
            confirm={t("deletion.confirm")}
            isInCard
          />
          <div className="flex flex-wrap gap-3">
            {isRefusal(remove.error, "ORDER_OPEN") && ordersLink}
            {!remove.isPending && !remove.isSuccess && cancel}
          </div>
        </>
      ) : (
        isWarned && (
          <>
            {send.error && <Alert tone="danger">{refusalText(send.error)}</Alert>}
            {isRefusal(send.error, "ORDER_OPEN") && ordersLink}
            <div className="flex flex-wrap gap-3">
              <Button
                variant="secondary"
                loading={send.isPending}
                onClick={() => sendCode().then(goToCode, () => undefined)}
              >
                {t("deletion.send")}
              </Button>
              {cancel}
            </div>
          </>
        )
      )}
    </AccountCard>
  );
}
