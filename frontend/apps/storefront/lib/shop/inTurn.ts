import { type Api, createApi } from "@dar-khadija/api-client";
import { sendWithRenewal } from "@/lib/auth/renewSession";

/** Makes a call of the shop as soon as the calls before it have their answers. */
export type InTurn = <T>(work: (api: Api) => Promise<T>) => Promise<T>;

/**
 * One call at a time. A read therefore never brings back what a write has just changed, and the first two
 * writes of a new visitor cannot make two guests, of which the browser would keep only the last.
 */
export function createTurns(onSignedOut: () => void): InTurn {
  let client: Api | undefined;
  let queue: Promise<unknown> = Promise.resolve();
  return (work) => {
    const run = queue.then(() =>
      work((client ??= createApi(window.location.origin, sendWithRenewal(onSignedOut)))),
    );
    queue = run.catch(() => undefined);
    return run;
  };
}
