import { useState } from "react";

interface Asked {
  isLoading: boolean;
  failureCount: number;
}

/**
 * True once each of them has an answer, or has failed a first time. It stays true when one is asked again,
 * so what opened on it does not close.
 */
export function useSettled(...queries: Asked[]) {
  const isWaiting = queries.some(({ isLoading, failureCount }) => isLoading && failureCount === 0);
  const [isSettled, setSettled] = useState(!isWaiting);
  if (!isWaiting && !isSettled) setSettled(true);
  return isSettled || !isWaiting;
}
