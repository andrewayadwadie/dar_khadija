"use client";

import { useState } from "react";
import { useToast } from "@/components/ToastProvider";
import { useErrorText } from "../use-error-text";
import { useSession } from "./session-provider";

/** Ends the session on the server and then opens the sign-in page. */
export function useSignOut() {
  const session = useSession();
  const errorText = useErrorText();
  const toast = useToast();
  const [pending, setPending] = useState(false);

  return {
    pending,
    async signOut({ everywhere = false } = {}) {
      setPending(true);
      try {
        await (everywhere ? session.signOutEverywhere() : session.signOut());
      } catch (error) {
        toast("danger", errorText(error));
        setPending(false);
      }
    },
  };
}
