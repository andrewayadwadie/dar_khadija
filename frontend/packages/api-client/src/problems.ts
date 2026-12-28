import type { components, paths } from "./schema";

type ProblemBody = components["schemas"]["ProblemBody"];
type Kind = components["schemas"]["ProblemKind"];

const PATH = "/api/v1/problems" satisfies keyof paths;

/** Together they stay below the 16 KB the API takes, also in Arabic. */
const LONGEST_MESSAGE = 1_000;
const LONGEST_STACK = 4_000;

/** So a page that breaks again and again does not keep anybody busy. */
const MOST_PER_VISIT = 5;

/** How the server of a website shows the API that it is ours. Its name is fixed there (ShopperAddress.cs). */
export const SECRET_HEADER = "X-Dk-Storefront-Secret";

const problemOf = (
  app: ProblemBody["app"],
  kind: Kind,
  thrown: unknown,
  page: string,
): ProblemBody => ({
  app,
  kind,
  message: String(thrown).slice(0, LONGEST_MESSAGE),
  stack: (thrown instanceof Error && thrown.stack?.slice(0, LONGEST_STACK)) || null,
  page,
  // From next.config.ts, which writes it into the scripts.
  release: process.env.RELEASE || "unknown",
});

/**
 * Tells the API about the errors of a page (016 FR-006). The API takes out whatever may be personal; `pageOf` already
 * leaves the number of an order out of the address.
 */
export function createProblemReports(app: ProblemBody["app"], pageOf: (path: string) => string) {
  const told = new Set<string>();

  function tellProblem(kind: Kind, thrown: unknown) {
    try {
      // With a digest it comes from the server of the website, which has reported it (instrumentation.ts).
      if (
        thrown instanceof Error &&
        ("digest" in thrown || thrown.stack?.includes("-extension://"))
      )
        return;
      const body = JSON.stringify(problemOf(app, kind, thrown, pageOf(location.pathname)));
      if (told.size === MOST_PER_VISIT || told.has(body)) return;
      told.add(body);
      navigator.sendBeacon(PATH, new Blob([body], { type: "application/json" }));
    } catch {
      // It is in the console of the browser.
    }
  }

  function watchProblems() {
    // Without an error it is a script of another site or a notice of the browser itself.
    addEventListener("error", ({ error }) => error && tellProblem("Script", error));
    addEventListener("unhandledrejection", ({ reason }) => tellProblem("Promise", reason));
  }

  return { tellProblem, watchProblems };
}

/**
 * The same for an error on the server of a website. `page` is the pattern of the route, never the address she asked for.
 * The secret is what lets it send more than one browser may.
 */
export async function reportServerProblem(app: ProblemBody["app"], thrown: unknown, page: string) {
  try {
    await fetch(new URL(PATH, process.env.API_URL || "https://localhost:7001"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        [SECRET_HEADER]: process.env.REVALIDATION_SECRET ?? "",
      },
      body: JSON.stringify(problemOf(app, "Server", thrown, page)),
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
  } catch {
    // The API is away. The error is in the log of this server.
  }
}
