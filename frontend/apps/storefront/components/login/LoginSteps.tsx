"use client";

import { useApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { Alert, Button, Skeleton } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { returnFromSignIn } from "@/lib/auth/returnPath";
import {
  type AuthReply,
  type CodeSent,
  firstStep,
  restoreStep,
  saveStep,
  type SignInStep,
} from "@/lib/auth/signInSteps";
import { useIsCustomer } from "@/lib/shop/ShopProvider";
import { CodeStep } from "./CodeStep";
import { PhoneStep } from "./PhoneStep";
import { type Policy, ProfileStep } from "./ProfileStep";
import { useSendCode } from "./useSendCode";

interface LoginStepsProps {
  locale: Locale;
  policies: Policy[];
}

const never = () => () => {};

/** Phone, code, and for a new customer her profile (010). */
export function LoginSteps(props: LoginStepsProps) {
  // Only the browser knows at which step she was.
  const isBrowser = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  return (
    <div className="grid gap-5 rounded-lg bg-surface-raised p-6 shadow-sm md:p-10">
      {isBrowser ? <Steps {...props} /> : <Placeholder />}
    </div>
  );
}

function Placeholder() {
  return (
    <div aria-hidden className="grid gap-5">
      <Skeleton className="h-10 w-1/2" />
      <Skeleton className="h-13" />
      <Skeleton className="h-19" />
      <Skeleton className="h-13.5" />
    </div>
  );
}

function Steps({ locale, policies }: LoginStepsProps) {
  const t = useTranslations("storefront.login");
  const isCustomer = useIsCustomer();
  const [current, setCurrent] = useState(restoreStep);
  const [notice, setNotice] = useState<string>();
  const [isListFull, setIsListFull] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const shown = isListFull ? "listsFull" : current.step;

  // Each step takes the place of the one before it, so its title is read out and in view.
  useEffect(() => title.current?.focus(), [shown]);

  // She is signed in already, perhaps since a moment ago in another tab.
  useEffect(() => {
    if (!isCustomer || isListFull) return;
    saveStep(firstStep);
    returnFromSignIn(locale);
  }, [isCustomer, isListFull, locale]);

  function go(next: SignInStep, reason?: string) {
    saveStep(next);
    setCurrent(next);
    setNotice(reason);
  }

  function answered({ status, registrationToken, listsFull }: AuthReply) {
    if (status === "registrationRequired" && registrationToken) {
      go({ step: "profile", phone: current.phone, registrationToken });
      return;
    }
    saveStep(firstStep);
    if (listsFull) setIsListFull(true);
    else returnFromSignIn(locale);
  }

  const restart = (reason?: string) => go({ step: "phone", phone: current.phone }, reason);

  return (
    <>
      <h1
        ref={title}
        tabIndex={-1}
        className="font-display text-display-md text-ink-heading outline-none"
      >
        {t(`${shown}.title`)}
      </h1>
      {isListFull ? (
        <>
          <Alert>{t("listsFull.text")}</Alert>
          <Button size="lg" block onClick={() => returnFromSignIn(locale)}>
            {t("listsFull.continue")}
          </Button>
        </>
      ) : current.step === "phone" ? (
        <PhoneStep locale={locale} phone={current.phone} notice={notice} onSent={go} />
      ) : current.step === "code" ? (
        <SignInCode
          locale={locale}
          sent={current}
          onSent={go}
          onChangePhone={() => restart()}
          onAnswer={answered}
        />
      ) : (
        <ProfileStep
          locale={locale}
          registrationToken={current.registrationToken}
          policies={policies}
          onRestart={restart}
          onAnswer={answered}
        />
      )}
    </>
  );
}

function SignInCode({
  onAnswer,
  ...step
}: {
  locale: Locale;
  sent: CodeSent;
  onSent: (sent: CodeSent) => void;
  onChangePhone: () => void;
  onAnswer: (reply: AuthReply) => void;
}) {
  const { challengeId, phone } = step.sent;
  const { mutateAsync } = useApi().useMutation("post", "/api/v1/auth/otp/verify");
  const send = useSendCode(step.locale);
  return (
    <CodeStep
      {...step}
      check={async (code) => onAnswer(await mutateAsync({ body: { challengeId, code } }))}
      sendAgain={() => send(phone)}
    />
  );
}
