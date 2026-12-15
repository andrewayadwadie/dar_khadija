"use client";

import { useSyncExternalStore } from "react";
import { THEME_KEY } from "./theme-key";

export type ThemeName = "light" | "dark";

const listeners = new Set<(theme: ThemeName) => void>();
let stopWatching: (() => void) | undefined;

const darkDevice = () => window.matchMedia("(prefers-color-scheme: dark)");

function preference(): ThemeName | "system" {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    // Storage can be blocked; the theme then follows the device.
    return "system";
  }
}

function get(): ThemeName {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function apply(mode: ThemeName | "system") {
  const effective = mode === "system" ? (darkDevice().matches ? "dark" : "light") : mode;
  document.documentElement.setAttribute("data-theme", effective);
  listeners.forEach((listener) => listener(effective));
  return effective;
}

function set(mode: ThemeName | "system") {
  try {
    if (mode === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, mode);
  } catch {
    // Not saved, but still applied to this page.
  }
  return apply(mode);
}

/** Applies the saved choice, or the device setting. */
function refresh() {
  apply(preference());
}

/** Follows the device, and a choice made in another tab. */
function watch() {
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_KEY || event.key === null) refresh();
  };
  const device = darkDevice();
  device.addEventListener("change", refresh);
  window.addEventListener("storage", onStorage);
  return () => {
    device.removeEventListener("change", refresh);
    window.removeEventListener("storage", onStorage);
  };
}

function subscribe(listener: (theme: ThemeName) => void) {
  listeners.add(listener);
  stopWatching ??= watch();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      stopWatching?.();
      stopWatching = undefined;
    }
  };
}

/** Light or dark, on <html data-theme>. ThemeScript sets the first value. */
export const theme = { preference, get, set, refresh, subscribe };

export function useTheme() {
  const current = useSyncExternalStore<ThemeName>(subscribe, get, () => "light");
  return [current, set] as const;
}
