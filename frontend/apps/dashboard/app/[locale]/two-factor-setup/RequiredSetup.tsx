"use client";

import { useState } from "react";
import { BackToSignIn } from "@/components/auth/BackToSignIn";
import { TwoFactorSetup } from "@/components/TwoFactorSetup";
import { useSignIn } from "@/lib/auth/use-sign-in";
import { useUnfinishedSignIn } from "@/lib/auth/use-unfinished-sign-in";

export function RequiredSetup() {
  const signIn = useUnfinishedSignIn("TwoFactorSetup");
  const proceed = useSignIn();
  const [turnedOn, setTurnedOn] = useState(false);
  if (!signIn) return null;

  return (
    <>
      <TwoFactorSetup
        email={signIn.email}
        challengeToken={signIn.challengeToken}
        onTurnedOn={() => setTurnedOn(true)}
        onFinish={({ signIn: next }) => {
          if (next) proceed(next, signIn.email, signIn.returnTo);
        }}
      />
      {!turnedOn && (
        <div>
          <BackToSignIn />
        </div>
      )}
    </>
  );
}
