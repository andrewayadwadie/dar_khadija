import { useApi } from "@dar-khadija/api-client";
import type { Locale } from "@dar-khadija/i18n";
import { codeSentTo } from "@/lib/auth/signInSteps";

/** Asks for a code on WhatsApp to sign in with, for the first time or again. */
export function useSendCode(locale: Locale) {
  const { mutateAsync } = useApi().useMutation("post", "/api/v1/auth/otp/send");
  return async (phone: string) =>
    codeSentTo(
      phone,
      await mutateAsync({ body: { phone, locale: locale === "ar" ? "Ar" : "En" } }),
    );
}
