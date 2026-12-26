"use client";

import type { Locale } from "@dar-khadija/i18n";
import { theme, type ThemeName } from "@dar-khadija/ui";
import { useState } from "react";

/** Cloudflare wants it to come from this very address, with nothing in between. */
const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

/** How long she waits for the check. After it her message goes out unchecked, which the server marks. */
const PATIENCE_MS = 8_000;

/** The wide box needs as much. The small one is 150 by 140 px. */
const WIDE_BOX_PX = 300;

/** The error of a box that nobody ticked in time. It may come beside the callback for it, or alone. */
const NOBODY_TICKED = "110620";

export interface TurnstileOptions {
  sitekey: string;
  action: string;
  appearance: "interaction-only";
  size: "flexible" | "compact";
  language: Locale;
  theme: ThemeName;
  "response-field": boolean;
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": (code: string) => void;
  "unsupported-callback": () => void;
  "before-interactive-callback": () => void;
  "after-interactive-callback": () => void;
  "timeout-callback": () => void;
}

export interface Turnstile {
  render: (place: HTMLElement, options: TurnstileOptions) => string | undefined;
  reset: (widget: string) => void;
  remove: (widget: string) => void;
}

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

/** A box waited for her tick until its time was over. */
export class NotTicked extends Error {
  override name = "NotTicked";
}

function loadTurnstile(): Promise<Turnstile> {
  return new Promise((resolve, reject) => {
    if (window.turnstile) return resolve(window.turnstile);
    const script =
      document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT}"]`) ??
      document.head.appendChild(Object.assign(document.createElement("script"), { src: SCRIPT }));
    const fail = () => {
      script.remove(); // So that it can be tried again.
      reject(new Error("Turnstile did not load."));
    };
    script.addEventListener("load", () => (window.turnstile ? resolve(window.turnstile) : fail()));
    script.addEventListener("error", fail);
  });
}

function createCheck(siteKey: string | null, language: Locale, onBox: (waits: boolean) => void) {
  let place: HTMLElement | null = null;
  let widget: string | undefined;
  let token: string | undefined;
  /** "asking": a box waits for her tick. "off": the check cannot run here, or not now. */
  let state: "idle" | "running" | "asking" | "off" = "idle";
  /** She pressed "send" and there was no token yet. */
  let sending: { go: (token: string | null) => void; stop: (reason: Error) => void } | undefined;
  let patience: number | undefined;

  function become(next: typeof state) {
    state = next;
    onBox(state === "asking");
    if (state === "off") settle(null);
    else hurry();
  }

  /** Only a box that waits for her may take longer than her patience. */
  function hurry() {
    window.clearTimeout(patience);
    if (sending && state !== "asking")
      patience = window.setTimeout(() => settle(null), PATIENCE_MS);
  }

  function settle(result: string | null | NotTicked) {
    window.clearTimeout(patience);
    if (result instanceof NotTicked) sending?.stop(result);
    else sending?.go(result);
    sending = undefined;
  }

  /** The widget goes on by itself: it renews a token that is too old and tries again after an error. */
  function draw(turnstile: Turnstile, where: HTMLElement, sitekey: string) {
    const wait = () => {
      token = undefined;
      become("running");
    };
    const giveUp = () => {
      token = undefined;
      become("off");
    };
    const notTicked = () => {
      settle(new NotTicked());
      wait();
    };
    return turnstile.render(where, {
      sitekey,
      action: "contact", // The server takes no token of another form.
      appearance: "interaction-only",
      size: where.clientWidth < WIDE_BOX_PX ? "compact" : "flexible",
      language,
      theme: theme.get(),
      "response-field": false,
      callback: (value) => {
        token = value;
        settle(value);
        become("running");
      },
      "expired-callback": wait,
      "error-callback": (code) => (String(code) === NOBODY_TICKED ? notTicked() : giveUp()),
      "unsupported-callback": giveUp,
      "before-interactive-callback": () => become("asking"),
      "after-interactive-callback": () => become("running"),
      "timeout-callback": notTicked,
    });
  }

  async function run() {
    const where = place;
    if (!siteKey || !where) return become("off");
    become("running");
    try {
      const turnstile = await loadTurnstile();
      if (place !== where) return; // The form is gone.
      widget = draw(turnstile, where, siteKey);
      if (!widget) become("off");
    } catch {
      if (place === where) become("off");
    }
  }

  return {
    /** The ref of the element the box is drawn in. */
    place(element: HTMLElement | null) {
      place = element;
      return () => {
        if (widget) window.turnstile?.remove(widget);
        window.clearTimeout(patience);
        place = null;
        widget = token = sending = undefined;
        state = "idle";
        onBox(false);
      };
    },
    /** She begins to fill in the form. Later calls do nothing. */
    start() {
      if (state === "idle") void run();
    },
    /** Null when the check could not run. Throws NotTicked. */
    readToken(): Promise<string | null> {
      if (token) return Promise.resolve(token);
      if (!siteKey || (state === "off" && widget)) return Promise.resolve(null);
      return new Promise((go, stop) => {
        sending = { go, stop };
        if (widget || state === "running") hurry();
        else void run();
      });
    },
    /** After every sending, because a token works once. */
    reset() {
      token = undefined;
      if (!widget) return;
      window.turnstile?.reset(widget);
      become("running");
    },
  };
}

/**
 * Cloudflare Turnstile on the contact form (014 US3). Nearly everyone passes without seeing anything. Only the server
 * says that a check failed: whatever goes wrong here only means that there is no token.
 */
export function useHumanCheck(siteKey: string | null, locale: Locale) {
  const [hasBox, setHasBox] = useState(false);
  const [check] = useState(() => createCheck(siteKey, locale, setHasBox));
  return { ...check, hasBox };
}
