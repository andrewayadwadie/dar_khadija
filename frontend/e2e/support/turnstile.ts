import type { BrowserContext } from "@playwright/test";

/** LocalHumanVerifier of the API lets the first one pass and refuses any other. */
const tokens = { passes: "XXXX.DUMMY.TOKEN.XXXX", fails: "a token that Cloudflare refuses" };

/** Each run of the check takes the next answer. The last one stays. */
type Answer = keyof typeof tokens | "asks";

/** In place of Cloudflare's script. "asks" draws a box as big as the real one, and passes once it is pressed. */
function stub(answers: Record<string, string>[], asks: string) {
  const widgets = new Map<string, { place: HTMLElement; options: Record<string, unknown> }>();
  let runs = 0;
  const tell = (options: Record<string, unknown>, event: string, value?: string) =>
    (options[event] as (value?: string) => void)(value);

  function run(id: string) {
    const { token = "" } = answers[Math.min(runs++, answers.length - 1)] ?? {};
    setTimeout(() => {
      const widget = widgets.get(id);
      if (!widget) return;
      const { place, options } = widget;
      if (token !== asks) return tell(options, "callback", token);
      // As Cloudflare draws it: a frame out of reach of our styles, so it stands on a line of text.
      const host = document.createElement("div");
      host.id = "captcha";
      const box = document.createElement("iframe");
      box.title = "CAPTCHA";
      box.srcdoc = "<button>CAPTCHA</button>";
      box.style.cssText =
        options.size === "compact"
          ? "border:none;width:150px;height:140px"
          : "border:none;width:100%;min-width:300px;height:65px";
      box.addEventListener("load", () => {
        box.contentDocument?.querySelector("button")?.addEventListener("click", () => {
          host.remove();
          tell(options, "after-interactive-callback");
          tell(options, "callback", answers[0]?.passes);
        });
      });
      host.attachShadow({ mode: "open" }).append(box);
      place.append(host);
      tell(options, "before-interactive-callback");
    }, 50);
  }

  Object.assign(window, {
    turnstile: {
      render(place: HTMLElement, options: Record<string, unknown>) {
        const id = `widget-${widgets.size + 1}`;
        widgets.set(id, { place, options });
        run(id);
        return id;
      },
      reset: run,
      remove: (id: string) => widgets.delete(id),
    },
  });
}

/** Puts another script in the place of Turnstile's, so no test needs Cloudflare. */
export async function replaceTurnstile(context: BrowserContext, ...answers: Answer[]) {
  const given = answers.map((answer) => ({
    token: answer === "asks" ? "asks" : tokens[answer],
    passes: tokens.passes,
  }));
  await context.route("https://challenges.cloudflare.com/**", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `(${stub.toString()})(${JSON.stringify(given)}, "asks")`,
    }),
  );
}

/** Her browser, or a program in it, does not let the script through. */
export const blockTurnstile = (context: BrowserContext) =>
  context.route("https://challenges.cloudflare.com/**", (route) => route.abort());
