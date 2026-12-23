"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import { formatCountdown, type Locale } from "@dar-khadija/i18n";
import { Alert, Button, CodeInput } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import type { CodeSent } from "@/lib/auth/signInSteps";
import { isRefusal, useRefusalText } from "./useRefusalText";
import { useSendCode } from "./useSendCode";

export type AuthReply = components["schemas"]["AuthReply"];

const CODE_LENGTH = 6;

export function CodeStep({
  locale,
  sent,
  onSent,
  onChangePhone,
  onAnswer,
}: {
  locale: Locale;
  sent: CodeSent;
  /** Another code was sent, or this one can no longer be used. */
  onSent: (sent: CodeSent) => void;
  onChangePhone: () => void;
  onAnswer: (reply: AuthReply) => void;
}) {
  const t = useTranslations("storefront.login.code");
  const refusalText = useRefusalText(locale);
  const [code, setCode] = useState("");
  const [now, setNow] = useState(Date.now);
  const field = useRef<HTMLInputElement>(null);
  const verify = useApi().useMutation("post", "/api/v1/auth/otp/verify");
  const again = useSendCode(locale);
  const error = verify.error ?? again.error;
  const isChecking = verify.isPending || verify.isSuccess;
  const isOver = now >= sent.expiresAt;
  const wait = Math.max(0, Math.ceil((sent.resendAt - now) / 1000));

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  function type(digits: string) {
    setCode(digits);
    if (digits.length < CODE_LENGTH || isChecking) return;
    again.reset();
    verify.mutate(
      { body: { challengeId: sent.challengeId, code: digits } },
      {
        onSuccess: onAnswer,
        onError(refusal) {
          setCode("");
          if (isRefusal(refusal, "OTP_EXPIRED", "OTP_LOCKED", "CUSTOMER_BLOCKED"))
            onSent({ ...sent, expiresAt: 0 });
        },
      },
    );
  }

  function sendAgain() {
    verify.reset();
    again.send(sent.phone, {
      onSent(next) {
        setCode("");
        setNow(Date.now());
        onSent(next);
        field.current?.focus();
      },
    });
  }

  return (
    <>
      <p className="text-body text-ink-muted">
        {t.rich("lead", {
          phone: () => (
            <bdi dir="ltr" className="font-semibold whitespace-nowrap text-ink">
              +20 {sent.phone}
            </bdi>
          ),
        })}{" "}
        <Button variant="link" className="h-auto! p-0!" onClick={onChangePhone}>
          {t("change")}
        </Button>
      </p>
      {error ? (
        <Alert tone="danger">{refusalText(error)}</Alert>
      ) : (
        isOver && <Alert tone="warning">{t("expired")}</Alert>
      )}
      <CodeInput
        ref={field}
        label={t("label")}
        value={code}
        onChange={type}
        length={CODE_LENGTH}
        // Not disabled while it is checked: she would lose the keyboard and her place.
        readOnly={isChecking}
        disabled={isOver && !isChecking}
      />
      {isChecking ? (
        <p role="status" className="text-body-sm text-ink-muted">
          {t("checking")}
        </p>
      ) : wait > 0 ? (
        <p className="text-body-sm text-ink-muted">
          {t.rich("countdown", {
            time: () => <bdi dir="ltr">{formatCountdown(wait, locale)}</bdi>,
          })}
        </p>
      ) : (
        <div className="grid justify-items-start gap-3">
          <p className="text-body-sm text-ink-muted">{t("missing")}</p>
          <Button
            variant={isOver ? "primary" : "outline"}
            loading={again.isPending}
            onClick={sendAgain}
          >
            {t("sendAgain")}
          </Button>
        </div>
      )}
    </>
  );
}
