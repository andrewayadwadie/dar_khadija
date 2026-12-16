"use client";

import { isLocale } from "@dar-khadija/i18n";
import { switchLocalePath } from "@dar-khadija/i18n/routing";
import { theme, useLocale } from "@dar-khadija/ui";
import { useRouter } from "next/navigation";
import { saveLocale, themeChoice } from "../preferences";
import { useRefresh } from "../use-refresh";
import { useSession } from "./session-provider";
import type { SignInResponse } from "./session";

const stepPages = {
  TwoFactorCode: "two-factor",
  NewPassword: "change-password",
  TwoFactorSetup: "two-factor-setup",
} as const;

/** Takes each answer of a sign-in to the next page: another step, or the dashboard. */
export function useSignIn() {
  const session = useSession();
  const refresh = useRefresh();
  const router = useRouter();
  const { lang } = useLocale();

  return function proceed(response: SignInResponse, email: string, returnTo: string) {
    if (response.step !== "SignedIn") {
      session.setUnfinishedSignIn({
        step: response.step,
        challengeToken: response.challengeToken ?? "",
        email,
        returnTo,
      });
      router.replace(`/${lang}/${stepPages[response.step]}`);
      return;
    }

    session.accept(response);
    session.setUnfinishedSignIn(null);
    const admin = response.admin;
    if (admin) refresh.setMe(admin);
    theme.set(themeChoice(admin?.preferredTheme));

    const saved = admin?.preferredLocale;
    if (isLocale(saved) && saved !== lang) {
      saveLocale(saved);
      // The language and direction of the whole document change.
      window.location.assign(switchLocalePath(returnTo, saved));
      return;
    }
    router.replace(switchLocalePath(returnTo, lang));
  };
}
