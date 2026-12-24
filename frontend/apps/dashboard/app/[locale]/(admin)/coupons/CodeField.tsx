"use client";

import { useApi } from "@dar-khadija/api-client";
import { Button, TextField } from "@dar-khadija/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useToast } from "@/components/ToastProvider";
import { useErrorText } from "@/lib/use-error-text";

export interface CodeFieldProps extends Omit<React.ComponentProps<typeof TextField>, "label"> {
  onGenerate: (code: string) => void;
}

/** The code, typed or made by the server, which knows the codes that are taken. */
export function CodeField({ onGenerate, ...field }: CodeFieldProps) {
  const t = useTranslations("dashboard.coupons.form");
  const errorText = useErrorText();
  const toast = useToast();
  const api = useApi();
  const queryClient = useQueryClient();
  const generate = useMutation({
    mutationFn: () =>
      // Never the code of before: each press is a new one.
      queryClient.fetchQuery({
        ...api.queryOptions("get", "/api/v1/admin/coupons/new-code"),
        staleTime: 0,
      }),
    onSuccess: ({ code }) => onGenerate(code),
    onError: (error) => toast("danger", errorText(error)),
  });

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
      <TextField
        {...field}
        label={t("code")}
        hint={t("codeHint")}
        dir="ltr"
        autoCapitalize="characters"
        spellCheck={false}
      />
      {/* Beside the field, not beside its label. */}
      <Button
        variant="outline"
        loading={generate.isPending}
        onClick={() => generate.mutate()}
        className="mt-7"
      >
        {t("generate")}
      </Button>
      <span role="status" className="sr-only">
        {generate.data && t("generated", { code: generate.data.code })}
      </span>
    </div>
  );
}
