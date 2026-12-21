"use client";

import { ApiError, useApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { Button, TextField } from "@dar-khadija/ui";
import { useState, type SubmitEvent } from "react";

type Feedback = "invalid" | "rateLimited" | "failed" | "thanks";

export function NewsletterForm({
  locale,
  consentId,
  labels,
}: {
  locale: Locale;
  consentId: string;
  labels: Record<Feedback | "title" | "phone" | "submit", string>;
}) {
  const signup = useApi().useMutation("post", "/api/v1/newsletter", { gcTime: 0 });
  const [phone, setPhone] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (signup.isPending) return;
    setFeedback(null);

    try {
      await signup.mutateAsync({ body: { phone, locale } });
      setPhone("");
      setFeedback("thanks");
    } catch (error) {
      if (error instanceof ApiError && error.code === "PHONE_INVALID") {
        setFeedback("invalid");
      } else if (error instanceof ApiError && error.status === 429) {
        setFeedback("rateLimited");
      } else {
        setFeedback("failed");
      }
    } finally {
      signup.reset();
    }
  }

  return (
    <form
      method="post"
      aria-label={labels.title}
      aria-describedby={consentId}
      onSubmit={submit}
      className="min-w-0"
    >
      <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <TextField
          type="tel"
          name="phone"
          required
          autoComplete="tel"
          maxLength={40}
          readOnly={signup.isPending}
          label={labels.phone}
          value={phone}
          onChange={(event) => {
            setPhone(event.target.value);
            setFeedback(null);
          }}
          error={feedback === "invalid" ? labels.invalid : undefined}
        />
        <Button
          type="submit"
          variant="secondary"
          loading={signup.isPending}
          className="min-h-12 sm:mt-6"
        >
          {labels.submit}
        </Button>
      </div>
      <p role="status" className={feedback === "invalid" ? "sr-only" : "mt-2 min-h-6 text-body-sm"}>
        {feedback && labels[feedback]}
      </p>
    </form>
  );
}
