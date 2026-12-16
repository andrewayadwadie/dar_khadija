"use client";

import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useSession } from "./session-provider";
import type { UnfinishedSignIn } from "./session";

/**
 * What the last step left for this page. Without it, for example after a reload, the sign-in page
 * opens and this is null.
 */
export function useUnfinishedSignIn(step: UnfinishedSignIn["step"]) {
  const session = useSession();
  const router = useRouter();
  const locale = useLocale();
  const [signIn] = useState(() => {
    const unfinished = session.unfinishedSignIn();
    return unfinished?.step === step ? unfinished : null;
  });

  useEffect(() => {
    if (!signIn) router.replace(`/${locale}/login`);
  }, [signIn, router, locale]);

  return signIn;
}
