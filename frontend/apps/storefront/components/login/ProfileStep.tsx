"use client";

import { ApiError, type components, useApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import {
  Alert,
  Button,
  Checkbox,
  DateOfBirthField,
  SegmentedControl,
  TextField,
} from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import type { AuthReply } from "./CodeStep";
import { isRefusal, useRefusalText } from "./useRefusalText";

/** The published pages she has to agree to. */
export type Policy = "terms" | "privacy";

interface Profile {
  fullName: string;
  dateOfBirth: string;
  gender: components["schemas"]["Gender"] | "";
  email: string;
  agreedToTerms: boolean;
}

const fields = ["fullName", "dateOfBirth", "gender", "email"] as const;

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
  const { control, formState, handleSubmit, setError, ...form } = useForm<Profile>({
    defaultValues: { fullName: "", dateOfBirth: "", gender: "", email: "", agreedToTerms: false },
  });
  const { errors } = formState;

  /** What the server refuses stands at its field. True when it is shown there. */
  function showAtField(refusal: unknown) {
    if (isRefusal(refusal, "AGE_TOO_YOUNG")) {
      setError("dateOfBirth", { message: t("tooYoung") }, { shouldFocus: true });
      return true;
    }
    if (isRefusal(refusal, "TERMS_REQUIRED")) {
      setError("agreedToTerms", { message: t("agreementError") }, { shouldFocus: true });
      // The shop published a page after this one was drawn: get the checkbox, and keep what she typed.
      if (policies.length === 0) router.refresh();
      return policies.length > 0;
    }
    if (!(refusal instanceof ApiError) || refusal.code !== "VALIDATION_FAILED") return false;
    const wrong = fields.filter((field) => refusal.errors?.[field]);
    wrong.forEach((field, index) =>
      setError(field, { message: t(`${field}Error`) }, { shouldFocus: index === 0 }),
    );
    return wrong.length > 0;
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
    <>
      <p className="text-body text-ink-muted">{t("lead")}</p>
      {register.error && <Alert tone="danger">{refusalText(register.error)}</Alert>}
      <form method="post" noValidate onSubmit={handleSubmit(submit)} className="grid gap-5">
        <TextField
          {...form.register("fullName", {
            validate: (name) =>
              (name.trim().length >= 2 && name.trim().length <= 100) || t("fullNameError"),
          })}
          label={t("fullName")}
          error={errors.fullName?.message}
          autoComplete="name"
          maxLength={100}
          required
        />
        <Controller
          name="dateOfBirth"
          control={control}
          rules={{
            pattern: { value: /^\d{4}-\d\d-\d\d$/, message: t("dateOfBirthError") },
            required: t("dateOfBirthError"),
          }}
          render={({ field: { ref, value, onChange } }) => (
            <DateOfBirthField
              ref={ref}
              value={value}
              onChange={onChange}
              error={errors.dateOfBirth?.message}
            />
          )}
        />
        <Controller
          name="gender"
          control={control}
          rules={{ required: t("genderError") }}
          render={({ field: { ref, value, onChange } }) => (
            <SegmentedControl
              ref={ref}
              label={t("gender")}
              options={[
                { value: "Female", label: t("female") },
                { value: "Male", label: t("male") },
              ]}
              value={value}
              onChange={onChange}
              error={errors.gender?.message}
            />
          )}
        />
        <TextField
          {...form.register("email", {
            validate: (email) => /^(\S+@\S+\.\S+)?$/.test(email.trim()) || t("emailError"),
          })}
          type="email"
          label={t("email")}
          error={errors.email?.message}
          autoComplete="email"
          maxLength={254}
        />
        {policies.length > 0 && (
          <Checkbox
            {...form.register("agreedToTerms", {
              validate: (agreed) => agreed || t("agreementError"),
            })}
            label={t.rich("agreement", {
              pages: policies.length > 1 ? "both" : (policies[0] ?? "both"),
              terms: (text) => <PolicyLink href={`/${locale}/policies/terms`}>{text}</PolicyLink>,
              privacy: (text) => (
                <PolicyLink href={`/${locale}/policies/privacy`}>{text}</PolicyLink>
              ),
            })}
            error={errors.agreedToTerms?.message}
            required
          />
        )}
        <Button type="submit" size="lg" block loading={register.isPending || register.isSuccess}>
          {t("submit")}
        </Button>
      </form>
    </>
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
