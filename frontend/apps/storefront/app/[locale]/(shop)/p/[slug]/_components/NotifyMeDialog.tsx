"use client";

import type { Locale } from "@dar-khadija/i18n";
import { Button, Drawer, IconButton, Modal, useLocale, useTouchControls } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { Fragment, useEffect, useRef, useState } from "react";
import { CodeStep } from "@/components/login/CodeStep";
import { PhoneForm } from "@/components/login/PhoneForm";
import { isRefusal } from "@/components/login/useRefusalText";
import { type CodeSent, codeSentTo, restoreCode, saveCode } from "@/lib/auth/signInSteps";
import { useInTurn } from "@/lib/shop/ShopProvider";

export interface NotifyMeDialogProps {
  open: boolean;
  locale: Locale;
  /** The product, its colour and its size, as she reads them. */
  choice: string[];
  variantId: number;
  onClose: () => void;
  /** Her number is confirmed, and she waits, unless the server refused the size itself. */
  onConfirmed: (refusal?: unknown) => void;
}

/**
 * A guest confirms her number to wait for a sold-out choice (016 US2), with the two steps of the sign-in. No account
 * is made. A code on its way is kept while the tab is open, since her phone may drop the page while she reads it.
 */
export function NotifyMeDialog({
  open,
  locale,
  choice,
  variantId,
  onClose,
  onConfirmed,
}: NotifyMeDialogProps) {
  const t = useTranslations("storefront.product.notify");
  const login = useTranslations("storefront.login");
  const { t: ui } = useLocale(locale);
  const inTurn = useInTurn();
  const touch = useTouchControls();
  const [sent, setSent] = useState(() => restoreCode("alert"));
  const [phone, setPhone] = useState("");
  const steps = useRef<HTMLDivElement>(null);
  const language = locale === "ar" ? "Ar" : "En";
  const title = sent ? login("code.title") : t("button");

  const step = sent ? "code" : "phone";
  useEffect(() => {
    if (open) steps.current?.querySelector("input")?.focus();
  }, [open, step]);

  function goToCode(next?: CodeSent) {
    saveCode("alert", next);
    setSent(next);
  }

  async function send(to: string) {
    const { data } = await inTurn((api) =>
      api.POST("/api/v1/back-in-stock/code", { body: { phone: to, locale: language } }),
    );
    if (!data) throw new Error("No code was sent");
    return codeSentTo(to, data);
  }

  async function check({ challengeId }: CodeSent, code: string) {
    let refused: unknown;
    try {
      await inTurn((api) =>
        api.POST("/api/v1/back-in-stock/confirm", {
          body: { variantId, challengeId, code, locale: language },
        }),
      );
    } catch (refusal) {
      // These come after the right code, which cannot be used again, so the page says them.
      if (!isRefusal(refusal, "VARIANT_IN_STOCK", "VARIANT_NOT_FOUND", "ALERT_LIMIT"))
        throw refusal;
      refused = refusal;
    }
    saveCode("alert");
    onConfirmed(refused);
  }

  const contents = (
    <div ref={steps} className="grid gap-5">
      <p className="text-label text-ink">
        {choice.map((part, index) => (
          <Fragment key={index}>
            {index > 0 && (locale === "ar" ? "، " : ", ")}
            <bdi>{part}</bdi>
          </Fragment>
        ))}
      </p>
      {sent ? (
        <CodeStep
          locale={locale}
          sent={sent}
          check={(code) => check(sent, code)}
          sendAgain={() => send(sent.phone)}
          onSent={goToCode}
          onChangePhone={() => {
            setPhone(sent.phone);
            goToCode();
          }}
        />
      ) : (
        <>
          <p className="text-body text-ink-muted">{t("lead")}</p>
          <PhoneForm
            locale={locale}
            label={login("phone.label")}
            hint={t("hint")}
            phone={phone}
            send={send}
            onSent={goToCode}
          >
            {(isSending) => (
              <Button type="submit" size="lg" block loading={isSending}>
                {login("phone.send")}
              </Button>
            )}
          </PhoneForm>
        </>
      )}
    </div>
  );

  if (!touch)
    return (
      <Modal open={open} onClose={onClose} title={title}>
        {contents}
      </Modal>
    );
  return (
    <Drawer side="bottom" open={open} onClose={onClose} label={title}>
      <div className="grid gap-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-title text-ink-heading">{title}</h2>
          <IconButton
            icon="close"
            variant="quiet"
            size="sm"
            label={ui("close")}
            onClick={onClose}
          />
        </div>
        {contents}
      </div>
    </Drawer>
  );
}
