"use client";

import { formatCountdown, type Locale } from "@dar-khadija/i18n";
import { Alert, Button, CodeInput } from "@dar-khadija/ui";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import type { CodeSent } from "@/lib/auth/signInSteps";
import { isRefusal, useRefusalText } from "./useRefusalText";

const CODE_LENGTH = 6;

/** Takes the code sent on WhatsApp: at the sign-in, for a new number, to wait for a size and to delete the account. */
export function CodeStep({
  locale,
  sent,
  check,
  sendAgain,
  onSent,
  onChangePhone,
  confirm,
  isInCard,
}: {
  locale: Locale;
  sent: CodeSent;
  /** Gives the code to the server and acts on its answer. Rejects with the server's refusal. */
  check: (code: string) => Promise<void>;
  sendAgain: () => Promise<CodeSent>;
  /** Another code was sent, or this one can no longer be used. */
  onSent: (sent: CodeSent) => void;
  /** Only where she typed the number herself. */
  onChangePhone?: () => void;
  /** Names what the code does, on a button. Without it the last digit already sends the code. */
  confirm?: string;
  /** One card of a page, which has its one primary button elsewhere. */
  isInCard?: boolean;
}) {
  const t = useTranslations("storefront.login.code");
  const refusalText = useRefusalText(locale);
  const [code, setCode] = useState("");
  const [now, setNow] = useState(Date.now);
  const field = useRef<HTMLInputElement>(null);
  const verify = useMutation({
    mutationFn: check,
    onError(refusal) {
      setCode("");
      if (isRefusal(refusal, "OTP_EXPIRED", "OTP_LOCKED", "CUSTOMER_BLOCKED"))
        onSent({ ...sent, expiresAt: 0 });
    },
  });
  const again = useMutation({
    mutationFn: sendAgain,
    onSuccess(next) {
      setCode("");
      setNow(Date.now());
      onSent(next);
      field.current?.focus();
    },
  });
  const error = verify.error ?? again.error;
  const isChecking = verify.isPending || verify.isSuccess;
  const isOver = now >= sent.expiresAt;
  const wait = Math.max(0, Math.ceil((sent.resendAt - now) / 1000));

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  function submit(digits: string) {
    if (digits.length < CODE_LENGTH || isChecking) return;
    again.reset();
    verify.mutate(digits);
  }

  function type(digits: string) {
    setCode(digits);
    if (!confirm) submit(digits);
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
        {onChangePhone && (
          <Button variant="link" className="h-auto! p-0!" onClick={onChangePhone}>
            {t("change")}
          </Button>
        )}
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
      {confirm && !isOver && (
        <Button
          variant="secondary"
          className="justify-self-start"
          loading={isChecking}
          disabled={code.length < CODE_LENGTH}
          onClick={() => submit(code)}
        >
          {confirm}
        </Button>
      )}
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
            variant={!isOver ? "outline" : isInCard ? "secondary" : "primary"}
            loading={again.isPending}
            onClick={() => {
              verify.reset();
              again.mutate();
            }}
          >
            {t("sendAgain")}
          </Button>
        </div>
      )}
    </>
  );
}
