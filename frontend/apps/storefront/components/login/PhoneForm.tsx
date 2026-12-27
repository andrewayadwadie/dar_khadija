"use client";

import type { Locale } from "@dar-khadija/i18n";
import { Alert, PhoneField } from "@dar-khadija/ui";
import { useMutation } from "@tanstack/react-query";
import { type ReactNode, useRef, useState } from "react";
import type { CodeSent } from "@/lib/auth/signInSteps";
import { isRefusal, useRefusalText } from "./useRefusalText";

/** Asks for a phone and sends a code to it: at the sign-in, for a new number of her account, and to wait for a size. */
export function PhoneForm({
  locale,
  label,
  hint,
  phone: typed = "",
  notice,
  ownNumber,
  send,
  onSent,
  children,
}: {
  locale: Locale;
  label: string;
  /** Under the field. */
  hint?: string;
  phone?: string;
  /** Why she is back at this step. */
  notice?: string;
  /** Says that the account has this number already. */
  ownNumber?: string;
  send: (phone: string) => Promise<CodeSent>;
  onSent: (sent: CodeSent) => void;
  /** The buttons, of which one submits. */
  children: (isSending: boolean) => ReactNode;
}) {
  const refusalText = useRefusalText(locale);
  const [phone, setPhone] = useState(typed);
  const field = useRef<HTMLInputElement>(null);
  const { mutate, isPending, error } = useMutation({
    mutationFn: send,
    onSuccess: onSent,
    onError: () => field.current?.focus(),
  });
  const wrong = isRefusal(error, "PHONE_INVALID", "PHONE_NOT_EGYPTIAN")
    ? refusalText(error)
    : isRefusal(error, "VALIDATION_FAILED") && ownNumber;

  return (
    <>
      {error && !wrong ? (
        <Alert tone="danger">{refusalText(error)}</Alert>
      ) : (
        !error && notice && <Alert tone="danger">{notice}</Alert>
      )}
      <form
        method="post" // Without JavaScript the number must not end up in the address.
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          mutate(phone);
        }}
        className="grid gap-5"
      >
        <PhoneField
          ref={field}
          label={label}
          hint={hint}
          error={wrong || undefined}
          value={phone}
          onChange={setPhone}
          required
        />
        {children(isPending)}
      </form>
    </>
  );
}
