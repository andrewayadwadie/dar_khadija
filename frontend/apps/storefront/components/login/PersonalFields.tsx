"use client";

import { ApiError, type components } from "@dar-khadija/api-client";
import { DateOfBirthField, SegmentedControl, TextField } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { Controller, useFormContext, type UseFormSetError } from "react-hook-form";
import { isRefusal } from "./useRefusalText";

/** What a form about a customer asks of her, when she registers and in her account. */
export interface PersonalDetails {
  fullName: string;
  dateOfBirth: string;
  gender: components["schemas"]["Gender"] | "";
  email: string;
}

const fields = ["fullName", "dateOfBirth", "gender", "email"] as const;

/** The fields of the form around them. It needs a FormProvider. */
export function PersonalFields() {
  const t = useTranslations("storefront.login.profile");
  const { control, formState, register } = useFormContext<PersonalDetails>();
  const { errors } = formState;

  return (
    <>
      <TextField
        {...register("fullName", {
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
        {...register("email", {
          validate: (email) => /^(\S+@\S+\.\S+)?$/.test(email.trim()) || t("emailError"),
        })}
        type="email"
        label={t("email")}
        error={errors.email?.message}
        autoComplete="email"
        maxLength={254}
      />
    </>
  );
}

/** Puts what the server refuses at its field. True when it stands there. */
export function useShowAtField(setError: UseFormSetError<PersonalDetails>) {
  const t = useTranslations("storefront.login.profile");
  return (refusal: unknown) => {
    if (isRefusal(refusal, "AGE_TOO_YOUNG")) {
      setError("dateOfBirth", { message: t("tooYoung") }, { shouldFocus: true });
      return true;
    }
    if (!(refusal instanceof ApiError) || refusal.code !== "VALIDATION_FAILED") return false;
    const wrong = fields.filter((field) => refusal.errors?.[field]);
    wrong.forEach((field, index) =>
      setError(field, { message: t(`${field}Error`) }, { shouldFocus: index === 0 }),
    );
    return wrong.length > 0;
  };
}
