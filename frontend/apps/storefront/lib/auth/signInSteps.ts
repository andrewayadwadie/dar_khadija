import type { components } from "@dar-khadija/api-client";

/** What the API says when she has signed in, or has to give her profile first. */
export type AuthReply = components["schemas"]["AuthReply"];

/** She typed the phone; a code was sent to it. The times are this device's own clock, in milliseconds. */
export interface CodeSent {
  step: "code";
  phone: string;
  challengeId: string;
  resendAt: number;
  expiresAt: number;
}

export type SignInStep =
  | { step: "phone"; phone: string }
  | CodeSent
  | { step: "profile"; phone: string; registrationToken: string };

export const firstStep: SignInStep = { step: "phone", phone: "" };

/** What the API says about a code it has just sent, by the clock of this device. */
export function codeSentTo(
  phone: string,
  { challengeId, resendAfterSeconds, expiresInSeconds }: components["schemas"]["CodeSent"],
): CodeSent {
  const now = Date.now();
  return {
    step: "code",
    phone,
    challengeId,
    resendAt: now + resendAfterSeconds * 1000,
    expiresAt: now + expiresInSeconds * 1000,
  };
}

const KEY = "dk-sign-in";

/**
 * Where she was. A phone may drop the page while she reads the code in WhatsApp, so the step is kept for as long
 * as the tab is open. Neither the code nor anything of her profile is.
 */
export function restoreStep(): SignInStep {
  const kept = read(KEY);
  return isStep(kept) ? kept : firstStep;
}

export const saveStep = (step: SignInStep) => write(KEY, step.step === "phone" ? undefined : step);

/** What else a code is sent for: a new number and deleting the account (010), and waiting for a size (016). */
type CodePurpose = "phone" | "deletion" | "alert";

/** The same for a code sent on her account page or a product page, while it can still be used. */
export function restoreCode(purpose: CodePurpose): CodeSent | undefined {
  const kept = read(`dk-code-${purpose}`);
  return isStep(kept) && kept.step === "code" && kept.expiresAt > Date.now() ? kept : undefined;
}

export const saveCode = (purpose: CodePurpose, sent?: CodeSent) =>
  write(`dk-code-${purpose}`, sent);

function read(key: string): unknown {
  try {
    return JSON.parse(sessionStorage.getItem(key) ?? "null");
  } catch {
    return null; // Private browsing can refuse storage, and anyone can write to it.
  }
}

function write(key: string, value?: SignInStep) {
  try {
    if (value) sessionStorage.setItem(key, JSON.stringify(value));
    else sessionStorage.removeItem(key);
  } catch {
    // Then the step lives as long as the page.
  }
}

function isStep(kept: unknown): kept is SignInStep {
  if (typeof kept !== "object" || kept === null) return false;
  const { step, phone, challengeId, registrationToken, resendAt, expiresAt } = kept as Record<
    string,
    unknown
  >;
  if (typeof phone !== "string") return false;
  if (step === "code")
    return (
      typeof challengeId === "string" && Number.isFinite(resendAt) && Number.isFinite(expiresAt)
    );
  return step === "profile" && typeof registrationToken === "string";
}
