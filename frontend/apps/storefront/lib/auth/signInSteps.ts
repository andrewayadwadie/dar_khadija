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

const KEY = "dk-sign-in";

/**
 * Where she was. A phone may drop the page while she reads the code in WhatsApp, so the step is kept for as long
 * as the tab is open. Neither the code nor anything of her profile is.
 */
export function restoreStep(): SignInStep {
  try {
    const kept: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    return isStep(kept) ? kept : firstStep;
  } catch {
    return firstStep; // Private browsing can refuse storage, and anyone can write to it.
  }
}

export function saveStep(step: SignInStep) {
  try {
    if (step.step === "phone") sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, JSON.stringify(step));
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
