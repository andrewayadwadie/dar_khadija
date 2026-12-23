import { useApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import type { CodeSent } from "@/lib/auth/signInSteps";

/** Asks for a code on WhatsApp, for the first time or again. */
export function useSendCode(locale: Locale) {
  const { mutate, ...call } = useApi().useMutation("post", "/api/v1/auth/otp/send");

  function send(
    phone: string,
    { onSent, onRefused }: { onSent: (sent: CodeSent) => void; onRefused?: () => void },
  ) {
    mutate(
      { body: { phone, locale: locale === "ar" ? "Ar" : "En" } },
      {
        onSuccess({ challengeId, resendAfterSeconds, expiresInSeconds }) {
          const now = Date.now();
          onSent({
            step: "code",
            phone,
            challengeId,
            resendAt: now + resendAfterSeconds * 1000,
            expiresAt: now + expiresInSeconds * 1000,
          });
        },
        onError: onRefused,
      },
    );
  }

  return { send, isPending: call.isPending, error: call.error, reset: call.reset };
}
