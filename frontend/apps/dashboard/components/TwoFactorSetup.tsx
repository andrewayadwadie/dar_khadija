"use client";

import { ApiError, type components, useApi } from "@dar-khadija/api-client";
import { BidiText } from "@dar-khadija/i18n";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  CodeInput,
  cx,
  Icon,
  Skeleton,
  useLocale,
} from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { type SubmitEvent, useState } from "react";
import { CODE_LENGTH } from "@/lib/auth/code";
import { useErrorText } from "@/lib/use-error-text";
import { Card } from "./Card";
import { CopyButton } from "./CopyButton";
import { FormError } from "./FormError";
import { PageHeader, type PageHeaderProps } from "./PageHeader";
import { RecoveryCodes } from "./RecoveryCodes";

type TurnedOn = components["schemas"]["TwoFactorTurnedOnResponse"];

export interface TwoFactorSetupProps {
  email: string;
  /** Only while signing in, when the Owner requires two-step verification. */
  challengeToken?: string;
  breadcrumbs?: PageHeaderProps["breadcrumbs"];
  /** Leaves without turning it on. */
  onLater?: () => void;
  onTurnedOn?: () => void;
  /** After the recovery codes are saved. */
  onFinish: (turnedOn: TurnedOn) => void;
}

/** Scan, confirm with a first code, then save the recovery codes. */
export function TwoFactorSetup({
  breadcrumbs,
  onTurnedOn,
  onFinish,
  ...setup
}: TwoFactorSetupProps) {
  const t = useTranslations("dashboard");
  const [turnedOn, setTurnedOn] = useState<TurnedOn>();

  if (turnedOn) {
    return (
      <>
        <PageHeader
          key="codes"
          title={t("recoveryCodes.title")}
          lead={t("recoveryCodes.lead")}
          breadcrumbs={breadcrumbs}
        />
        <SaveCodes codes={turnedOn.recoveryCodes} onFinish={() => onFinish(turnedOn)} />
      </>
    );
  }
  return (
    <>
      <PageHeader
        key="setup"
        title={t("twoFactor.title")}
        lead={t("twoFactor.lead")}
        breadcrumbs={breadcrumbs}
      />
      {setup.challengeToken && (
        <Alert tone="warning" title={t("twoFactor.requiredTitle")}>
          {t("twoFactor.requiredText")}
        </Alert>
      )}
      <ScanAndConfirm
        {...setup}
        onTurnedOn={(result) => {
          setTurnedOn(result);
          onTurnedOn?.();
        }}
      />
    </>
  );
}

function ScanAndConfirm({
  email,
  challengeToken,
  onLater,
  onTurnedOn,
}: Pick<TwoFactorSetupProps, "email" | "challengeToken" | "onLater"> & {
  onTurnedOn: (result: TurnedOn) => void;
}) {
  const t = useTranslations("dashboard.twoFactor");
  const codeTexts = useTranslations("dashboard.auth.code");
  const common = useTranslations("dashboard.common");
  const errorText = useErrorText();
  const api = useApi();
  // Every call makes a new key and the last one counts, so it is asked for once per visit.
  const setup = api.useQuery(
    "post",
    "/api/v1/admin/auth/2fa/setup",
    { body: { challengeToken } },
    {
      staleTime: Infinity,
      gcTime: 0,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      retry: false,
    },
  );
  const confirm = api.useMutation("post", "/api/v1/admin/auth/2fa/confirm");
  const [code, setCode] = useState("");
  const [incomplete, setIncomplete] = useState(false);

  function submit(event: SubmitEvent) {
    event.preventDefault();
    setIncomplete(code.length < CODE_LENGTH);
    if (code.length < CODE_LENGTH) return;
    confirm.mutate(
      { body: { code, challengeToken } },
      { onSuccess: onTurnedOn, onError: () => setCode("") },
    );
  }

  if (setup.isError) {
    const canRetry = !(setup.error instanceof ApiError) || setup.error.status !== 409;
    return (
      <Alert
        tone="danger"
        action={
          canRetry && (
            <Button variant="outline" size="sm" onClick={() => void setup.refetch()}>
              {common("retry")}
            </Button>
          )
        }
      >
        {errorText(setup.error)}
      </Alert>
    );
  }

  return (
    <Card className="gap-6! lg:p-8!">
      <Steps current={setup.data ? 1 : 0} />
      <div className="grid gap-8 lg:grid-cols-2 lg:divide-x lg:divide-line rtl:lg:divide-x-reverse">
        <section className="flex flex-col gap-3 lg:pe-8">
          <h2 className="font-display text-heading-3 text-ink-heading">{t("scanTitle")}</h2>
          <p className="text-body text-ink-muted">
            <BidiText>{t("scanText")}</BidiText>
          </p>
          <div className="flex flex-wrap items-center gap-5">
            {/* White in both themes: phones cannot read a dark code. */}
            <div className="grid size-51 flex-none place-items-center rounded-md border border-line bg-[white]">
              {setup.data ? (
                <Image
                  src={setup.data.qrImage}
                  alt={t("qr")}
                  width={176}
                  height={176}
                  unoptimized
                />
              ) : (
                <Skeleton className="size-44" />
              )}
            </div>
            <div className="grid min-w-60 flex-1 gap-2">
              <p className="text-label text-ink">{t("cannotScan")}</p>
              <div className="flex items-center justify-between gap-3 rounded-sm bg-surface-sunken p-3">
                {setup.data ? (
                  <>
                    <code
                      dir="ltr"
                      className="[font-family:ui-monospace,Menlo,monospace] text-body wrap-anywhere text-ink"
                    >
                      {setup.data.key.match(/.{1,4}/g)?.join(" ")}
                    </code>
                    <CopyButton text={setup.data.key} label={t("copyKey")} iconOnly />
                  </>
                ) : (
                  <Skeleton className="h-9 w-full" />
                )}
              </div>
              <p className="text-caption wrap-anywhere text-ink-muted">
                {t("account")} <bdi dir="ltr">Dar Khadija • {email}</bdi>
              </p>
            </div>
          </div>
        </section>
        <form noValidate onSubmit={submit} className="flex flex-col gap-3">
          <h2 className="font-display text-heading-3 text-ink-heading">{t("confirmTitle")}</h2>
          <p className="text-body text-ink-muted">{t("confirmText")}</p>
          <FormError error={confirm.error} />
          <CodeInput
            label={codeTexts("label")}
            error={incomplete ? codeTexts("needed") : undefined}
            value={code}
            onChange={setCode}
          />
          <div className="flex flex-wrap gap-3 pt-3">
            <Button type="submit" size="lg" disabled={!setup.data} loading={confirm.isPending}>
              {t("submit")}
            </Button>
            {onLater && (
              <Button size="lg" variant="ghost" onClick={onLater}>
                {t("later")}
              </Button>
            )}
          </div>
        </form>
      </div>
    </Card>
  );
}

function SaveCodes({ codes, onFinish }: { codes: string[]; onFinish: () => void }) {
  const t = useTranslations("dashboard");
  const [saved, setSaved] = useState(false);

  return (
    <Card className="gap-5! lg:p-8!">
      <Steps current={2} />
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-display text-heading-3 text-ink-heading">{t("recoveryCodes.nowOn")}</h2>
        <Badge tone="success">{t("twoFactor.on")}</Badge>
      </div>
      <RecoveryCodes codes={codes} />
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-4">
        <Checkbox
          label={t("recoveryCodes.saved")}
          checked={saved}
          onChange={(event) => setSaved(event.target.checked)}
        />
        <Button size="lg" disabled={!saved} onClick={onFinish}>
          {t("recoveryCodes.finish")}
        </Button>
      </div>
    </Card>
  );
}

const steps = ["stepScan", "stepConfirm", "stepSave"] as const;

function Steps({ current }: { current: number }) {
  const t = useTranslations("dashboard.twoFactor");
  const common = useTranslations("dashboard.password");
  const { num } = useLocale();

  return (
    <ol aria-label={t("steps")} className="flex flex-wrap items-center gap-3">
      {steps.map((step, index) => (
        <li
          key={step}
          aria-current={index === current ? "step" : undefined}
          className={cx("flex items-center gap-3", index > 0 && "md:flex-1")}
        >
          {index > 0 && <span aria-hidden className="h-px flex-1 bg-line max-md:hidden" />}
          <span
            className={cx(
              "grid size-8 flex-none place-items-center rounded-full border-[1.5px] text-label",
              index < current && "border-transparent bg-success text-surface-raised",
              index === current && "border-transparent bg-secondary text-on-secondary",
              index > current && "border-line-strong text-ink-muted",
            )}
          >
            {index < current ? (
              <Icon name="check" size={18} label={common("met")} />
            ) : (
              num(index + 1)
            )}
          </span>
          <span className={cx("text-label", index > current ? "text-ink-muted" : "text-ink")}>
            {t(step)}
          </span>
        </li>
      ))}
    </ol>
  );
}
