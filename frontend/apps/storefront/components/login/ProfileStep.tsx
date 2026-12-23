"use client";

import { useApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { Alert, Button, Checkbox } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { FormProvider, useForm, useFormContext } from "react-hook-form";
import type { AuthReply } from "@/lib/auth/signInSteps";
import { type PersonalDetails, PersonalFields, useShowAtField } from "./PersonalFields";
import { isRefusal, useRefusalText } from "./useRefusalText";

/** The published pages she has to agree to. */
export type Policy = "terms" | "privacy";

interface Profile extends PersonalDetails {
  agreedToTerms: boolean;
}

export function ProfileStep({
  locale,
  registrationToken,
  policies,
  onRestart,
  onAnswer,
}: {
  locale: Locale;
  registrationToken: string;
  policies: Policy[];
  /** The phone has to be proven again, for this reason. */
  onRestart: (reason: string) => void;
  onAnswer: (reply: AuthReply) => void;
}) {
  const t = useTranslations("storefront.login.profile");
  const refusalText = useRefusalText(locale);
  const router = useRouter();
  const register = useApi().useMutation("post", "/api/v1/auth/register");
  const form = useForm<Profile>({
    defaultValues: { fullName: "", dateOfBirth: "", gender: "", email: "", agreedToTerms: false },
  });
  const { handleSubmit, setError } = form;
  const showPersonal = useShowAtField(setError);

  function showAtField(refusal: unknown) {
    if (!isRefusal(refusal, "TERMS_REQUIRED")) return showPersonal(refusal);
    setError("agreedToTerms", { message: t("agreementError") }, { shouldFocus: true });
    // The shop published a page after this one was drawn: get the checkbox, and keep what she typed.
    if (policies.length === 0) router.refresh();
    return policies.length > 0;
  }

  function submit({ gender, email, ...profile }: Profile) {
    if (!gender) return;
    register.mutate(
      {
        body: {
          ...profile,
          gender,
          email: email.trim() || null,
          registrationToken,
          locale: locale === "ar" ? "Ar" : "En",
        },
      },
      {
        onSuccess: onAnswer,
        onError(refusal) {
          if (isRefusal(refusal, "REGISTRATION_EXPIRED", "PHONE_TAKEN"))
            onRestart(refusalText(refusal));
          else if (showAtField(refusal)) register.reset();
        },
      },
    );
  }

  return (
    <FormProvider {...form}>
      <p className="text-body text-ink-muted">{t("lead")}</p>
      {register.error && <Alert tone="danger">{refusalText(register.error)}</Alert>}
      <form method="post" noValidate onSubmit={handleSubmit(submit)} className="grid gap-5">
        <PersonalFields />
        {policies.length > 0 && <Agreement locale={locale} policies={policies} />}
        <Button type="submit" size="lg" block loading={register.isPending || register.isSuccess}>
          {t("submit")}
        </Button>
      </form>
    </FormProvider>
  );
}

/** A part of its own, because the form puts the focus on the first wrong field in the order they are drawn. */
function Agreement({ locale, policies }: { locale: Locale; policies: Policy[] }) {
  const t = useTranslations("storefront.login.profile");
  const { formState, register } = useFormContext<Profile>();

  return (
    <Checkbox
      {...register("agreedToTerms", { validate: (agreed) => agreed || t("agreementError") })}
      label={t.rich("agreement", {
        pages: policies.length > 1 ? "both" : (policies[0] ?? "both"),
        terms: (text) => <PolicyLink href={`/${locale}/policies/terms`}>{text}</PolicyLink>,
        privacy: (text) => <PolicyLink href={`/${locale}/policies/privacy`}>{text}</PolicyLink>,
      })}
      error={formState.errors.agreedToTerms?.message}
      required
    />
  );
}

/** Opens in a new tab, so that what she typed is still here afterwards. */
function PolicyLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-accent-text underline underline-offset-4"
    >
      {children}
    </a>
  );
}
