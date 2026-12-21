"use client";

import { useSyncExternalStore } from "react";

const touchQuery = "(hover: none) and (pointer: coarse)";
const isTouch = () => window.matchMedia?.(touchQuery).matches ?? false;

function subscribe(onChange: () => void) {
  const query = window.matchMedia?.(touchQuery);
  query?.addEventListener?.("change", onChange);
  return () => query?.removeEventListener?.("change", onChange);
}

export function useTouchControls() {
  return useSyncExternalStore(subscribe, isTouch, () => false);
}
