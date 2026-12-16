"use client";

import { ApiError } from "@dar-khadija/api-client";
import { useEffect, useState } from "react";

const LONGEST = 15 * 60_000;

export interface Lockout {
  endsAt: number;
  /** 0 when a new try is allowed. */
  secondsLeft: number;
  /** When it was first shown, for the one announcement. */
  minutesAtStart: number;
}

const secondsUntil = (time: number) => Math.max(0, Math.ceil((time - Date.now()) / 1000));

/** Counts down to the end of a lockout. Null until a call was refused because of one. */
export function useLockout() {
  const [lockout, setLockout] = useState<Lockout | null>(null);

  useEffect(() => {
    if (!lockout || lockout.secondsLeft === 0) return;
    // Measured against the clock each time, so a sleeping device does not fall behind.
    const nextSecond = lockout.endsAt - (lockout.secondsLeft - 1) * 1000;
    const timer = setTimeout(
      () => setLockout({ ...lockout, secondsLeft: secondsUntil(lockout.endsAt) }),
      Math.max(0, nextSecond - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [lockout]);

  /** Give it every failed call: any other error ends the countdown. */
  function update(error: unknown) {
    if (!(error instanceof ApiError) || error.code !== "AUTH_LOCKED") {
      setLockout(null);
      return;
    }
    // The device's clock may be wrong, but no lockout is longer than this.
    const longest = Date.now() + LONGEST;
    const endsAt = Math.min(Date.parse(error.lockoutEndsAt ?? "") || longest, longest);
    const secondsLeft = secondsUntil(endsAt);
    setLockout({ endsAt, secondsLeft, minutesAtStart: Math.ceil(secondsLeft / 60) });
  }

  return { lockout, update };
}
