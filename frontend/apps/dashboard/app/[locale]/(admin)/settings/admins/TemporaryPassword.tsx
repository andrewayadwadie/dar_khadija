"use client";

import { Button, TextField } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";
import type { Ref } from "react";
import { CopyButton } from "@/components/CopyButton";
import { createTemporaryPassword } from "@/lib/password";

/** Shown as plain text: the Owner has to pass it on. */
export function TemporaryPassword({
  value,
  onChange,
  hint,
  error,
  ref,
}: {
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string;
  ref?: Ref<HTMLInputElement>;
}) {
  const t = useTranslations("dashboard.password");

  return (
    <div className="grid gap-2">
      <TextField
        ref={ref}
        label={t("temporary")}
        dir="ltr"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        hint={hint}
        error={error}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => onChange(createTemporaryPassword())}>
          {t("generate")}
        </Button>
        <CopyButton text={value} variant="ghost" size="sm" />
      </div>
    </div>
  );
}
