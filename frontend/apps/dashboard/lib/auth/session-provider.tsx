"use client";

import { ApiProvider } from "@dar-khadija/api-client";
import { defaultLocale, isLocale } from "@dar-khadija/i18n";
import { createContext, type ReactNode, useContext, useState } from "react";
import { signInPath } from "./return-path";
import { createSession, type Session } from "./session";

const SessionContext = createContext<Session | null>(null);

/** API hooks that send the admin's token. Wrap the app in this once. */
export function SessionProvider({ baseUrl, children }: { baseUrl: string; children: ReactNode }) {
  const [session] = useState(() => createSession({ baseUrl, onSignedOut: goToSignIn }));

  return (
    <SessionContext value={session}>
      <ApiProvider baseUrl={baseUrl} fetch={session.fetch}>
        {children}
      </ApiProvider>
    </SessionContext>
  );
}

export function useSession() {
  const session = useContext(SessionContext);
  if (!session) {
    throw new Error("Wrap the app in <SessionProvider> to use the session.");
  }
  return session;
}

/** Loads the page anew, so nothing that the last admin saw stays in memory. */
function goToSignIn() {
  const { pathname, search } = window.location;
  const requested = pathname.split("/")[1];
  window.location.assign(
    signInPath(isLocale(requested) ? requested : defaultLocale, pathname + search),
  );
}
