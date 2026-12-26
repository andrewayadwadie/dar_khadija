import { act } from "@testing-library/react";
import { vi } from "vitest";
import type { Turnstile, TurnstileOptions } from "./useHumanCheck";

type Event = {
  [Name in keyof TurnstileOptions]: TurnstileOptions[Name] extends (...values: never[]) => unknown
    ? Name
    : never;
}[keyof TurnstileOptions];

const scripts = () =>
  document.querySelectorAll('script[src^="https://challenges.cloudflare.com/turnstile/"]');

/** In place of Cloudflare's script, which Node does not load. Each test starts without one. */
export function fakeTurnstile() {
  scripts().forEach((script) => script.remove());
  delete window.turnstile;
  let options: TurnstileOptions | undefined;
  const turnstile = {
    render: vi.fn<Turnstile["render"]>((_, given) => {
      options = given;
      return "widget-1";
    }),
    reset: vi.fn<Turnstile["reset"]>(),
    remove: vi.fn<Turnstile["remove"]>(),
  };
  const come = (event: "load" | "error") =>
    act(async () => {
      scripts()[0]?.dispatchEvent(new Event(event));
      await Promise.resolve();
    });

  return {
    ...turnstile,
    scripts,
    /** The script has come and works. */
    async load() {
      window.turnstile = turnstile;
      await come("load");
    },
    /** What some blockers do: an empty script in its place. */
    loadNothing: () => come("load"),
    block: () => come("error"),
    /** What the widget tells the page. */
    tell: (event: Event, value = "") =>
      act(async () => {
        options?.[event](value);
        await Promise.resolve();
      }),
  };
}
