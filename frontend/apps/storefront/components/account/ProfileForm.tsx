"use client";

import { type components, useApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { Alert, Button, SegmentedControl, Toast } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Controller, FormProvider, useForm } from "react-hook-form";
import { type Profile, useKeepProfile } from "@/lib/auth/useProfile";
import { type PersonalDetails, PersonalFields, useShowAtField } from "../login/PersonalFields";
import { useRefusalText } from "../login/useRefusalText";
import { AccountCard } from "./AccountCard";

interface Details extends PersonalDetails {
  preferredLocale: components["schemas"]["Language"];
}

const detailsOf = ({
  fullName,
  dateOfBirth,
  gender,
  email,
  preferredLocale,
}: Profile): Details => ({
  fullName,
  dateOfBirth,
  gender,
  email: email ?? "",
  preferredLocale,
});

export function ProfileForm({ locale, profile }: { locale: Locale; profile: Profile }) {
  const t = useTranslations("storefront.account.profile");
  const refusalText = useRefusalText(locale);
  const [isSaved, setIsSaved] = useState(false);
  const keep = useKeepProfile();
  const save = useApi().useMutation("put", "/api/v1/me");
  const form = useForm<Details>({
    // A change she made elsewhere shows here too, but not over what she is typing.
    values: detailsOf(profile),
    resetOptions: { keepDirtyValues: true },
  });
  const showAtField = useShowAtField(form.setError);

  function submit({ gender, email, ...details }: Details) {
    if (!gender) return;
    setIsSaved(false);
    save.mutate(
      { body: { ...details, gender, email: email.trim() || null } },
      {
        onSuccess(saved) {
          // What she typed is saved now, so it is no longer hers to keep over the server's answer.
          form.reset(detailsOf(saved), { keepDirtyValues: false });
          setIsSaved(true);
          void keep(saved);
        },
        onError(refusal) {
          if (showAtField(refusal)) save.reset();
        },
      },
    );
  }

  return (
    <AccountCard title={t("details")}>
      {save.error && <Alert tone="danger">{refusalText(save.error)}</Alert>}
      <FormProvider {...form}>
        <form method="post" noValidate onSubmit={form.handleSubmit(submit)} className="grid gap-5">
          <PersonalFields />
          <Controller
            name="preferredLocale"
            control={form.control}
            render={({ field: { ref, value, onChange } }) => (
              <SegmentedControl
                ref={ref}
                label={t("language")}
                options={[
                  { value: "Ar", label: t("arabic") },
                  { value: "En", label: t("english") },
                ]}
                value={value}
                onChange={onChange}
              />
            )}
          />
          <Button
            type="submit"
            size="lg"
            loading={save.isPending}
            className="sm:justify-self-start"
          >
            {t("save")}
          </Button>
        </form>
      </FormProvider>
      <Toast tone="success" open={isSaved} onClose={() => setIsSaved(false)}>
        {t("saved")}
      </Toast>
    </AccountCard>
  );
}
