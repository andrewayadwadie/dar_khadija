import { ApiError, type components, createApi, useApi } from "@dar-khadija/api-client";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ar from "../../../../packages/i18n/src/messages/ar.json";
import { signInPath } from "./return-path";
import { createSession } from "./session";
import { SessionProvider, useSession } from "./session-provider";

vi.mock("next/image", () => ({ default: () => null }));
vi.mock("next/navigation", () => ({ usePathname: () => "/ar/orders" }));

const baseUrl = "https://api.test";
const me = `${baseUrl}/api/v1/admin/auth/me`;
const refresh = `${baseUrl}/api/v1/admin/auth/refresh`;
const profile = { id: 1, fullName: "Mona" };

type Answer = Response | Promise<Response>;
type Handler = (request: Request) => Answer;

const network = vi.fn<(request: Request) => Promise<Response>>();
const onSignedOut = vi.fn();
const onRefused = vi.fn();

const problem = (status: number, code: string) =>
  Response.json({ title: code, status, code, traceId: "t" }, { status });
const tokenOf = (request: Request) => request.headers.get("Authorization");
const callsTo = (url: string) => network.mock.calls.filter(([request]) => request.url === url);

/** An API that accepts only the newest access token. */
function serve(routes: Record<string, Handler> = {}) {
  let issued = 0;
  network.mockImplementation(async (request) => {
    const custom = routes[request.url];
    if (custom) return custom(request);
    if (request.url === refresh) {
      issued += 1;
      return Response.json({ accessToken: `token-${issued}`, expiresIn: 900 });
    }
    return tokenOf(request) === `Bearer token-${issued}`
      ? Response.json(profile)
      : problem(401, "UNAUTHORIZED");
  });
}

function open() {
  const session = createSession({ baseUrl, onSignedOut, onRefused });
  return { session, api: createApi(baseUrl, session.fetch) };
}

const signedIn = (accessToken: string): components["schemas"]["SignInResponse"] => ({
  step: "SignedIn",
  accessToken,
  expiresIn: 900,
  challengeToken: null,
  admin: null,
});

beforeEach(() => {
  vi.stubGlobal("fetch", network);
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  network.mockReset();
  onSignedOut.mockReset();
});

describe("renewing the access token", () => {
  it("happens once for calls that fail at the same moment", async () => {
    serve();
    const { api } = open();

    const answers = await Promise.all([1, 2, 3].map(() => api.GET("/api/v1/admin/auth/me")));

    expect(answers.map(({ data }) => data?.fullName)).toEqual(["Mona", "Mona", "Mona"]);
    expect(callsTo(refresh)).toHaveLength(1);
  });

  it("is not repeated for a call that was sent with an older token", async () => {
    serve();
    const { api, session } = open();
    session.accept(signedIn("old"));
    let answerSlowly: (response: Response) => void = () => {};
    serve({
      [me]: (request) =>
        tokenOf(request) === "Bearer old"
          ? new Promise((resolve) => (answerSlowly = resolve))
          : Response.json(profile),
    });

    const slow = api.GET("/api/v1/admin/auth/me");
    await vi.waitFor(() => expect(callsTo(me)).toHaveLength(1));
    session.accept(signedIn("new"));
    answerSlowly(problem(401, "UNAUTHORIZED"));

    expect((await slow).data?.fullName).toBe("Mona");
    expect(callsTo(refresh)).toHaveLength(0);
  });

  it("sends the same body again", async () => {
    const bodies: string[] = [];
    serve({
      [me]: async (request) => {
        bodies.push(await request.text());
        return tokenOf(request) === "Bearer token-1"
          ? Response.json(profile)
          : problem(401, "UNAUTHORIZED");
      },
    });
    const { api, session } = open();
    session.accept(signedIn("expired"));

    await api.PUT("/api/v1/admin/auth/me", { body: { fullName: "Mona" } });

    expect(bodies).toEqual(['{"fullName":"Mona"}', '{"fullName":"Mona"}']);
  });

  it("is tried once only", async () => {
    serve({ [me]: () => problem(401, "UNAUTHORIZED") });
    const { api } = open();

    await expect(api.GET("/api/v1/admin/auth/me")).rejects.toMatchObject({ status: 401 });
    expect(callsTo(me)).toHaveLength(1);
    expect(callsTo(refresh)).toHaveLength(1);
  });

  it("takes turns with other tabs", async () => {
    let letGo = () => {};
    const otherTab = new Promise<void>((resolve) => (letGo = resolve));
    const request = vi.fn(async (_name: string, work: () => Promise<unknown>) => {
      await otherTab;
      return work();
    });
    vi.stubGlobal("navigator", { locks: { request } });
    serve();
    const { api } = open();

    const answer = api.GET("/api/v1/admin/auth/me");
    await vi.waitFor(() => expect(request).toHaveBeenCalledOnce());
    expect(callsTo(refresh)).toHaveLength(0);
    letGo();

    expect((await answer).data?.fullName).toBe("Mona");
  });

  it("is not needed for what everyone may read", async () => {
    serve({ [`${baseUrl}/api/v1/ping`]: () => Response.json({ version: "1", time: "" }) });
    const { api, session } = open();
    session.accept(signedIn("token"));

    await api.GET("/api/v1/ping");

    expect(network).toHaveBeenCalledOnce();
    expect(network.mock.calls.map(([request]) => tokenOf(request))).toEqual([null]);
  });

  it("is not tried for a required setup, which comes before the first session", async () => {
    const setup = `${baseUrl}/api/v1/admin/auth/2fa/setup`;
    serve({ [setup]: () => Response.json({ key: "KEY" }), [refresh]: () => problem(401, "X") });
    const { api, session } = open();
    session.setUnfinishedSignIn({
      step: "TwoFactorSetup",
      challengeToken: "open-step",
      email: "mona@example.com",
      returnTo: "/ar",
    });

    const { data } = await api.POST("/api/v1/admin/auth/2fa/setup", {
      body: { challengeToken: "open-step" },
    });

    expect(data?.key).toBe("KEY");
    expect(callsTo(refresh)).toHaveLength(0);
    expect(onSignedOut).not.toHaveBeenCalled();
  });

  it("goes to sign-in when the session is over", async () => {
    serve({ [refresh]: () => problem(401, "AUTH_SESSION_ENDED") });
    const { api } = open();

    await expect(api.GET("/api/v1/admin/auth/me")).rejects.toMatchObject({
      code: "AUTH_SESSION_ENDED",
    });
    expect(onSignedOut).toHaveBeenCalledOnce();
  });

  it.each([
    ["the API cannot be reached", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["the API has a problem", () => problem(500, "UNEXPECTED_ERROR")],
  ])("keeps the session when %s", async (_name, answer) => {
    serve({ [refresh]: answer });
    const { api } = open();

    await expect(api.GET("/api/v1/admin/auth/me")).rejects.toBeInstanceOf(ApiError);
    expect(onSignedOut).not.toHaveBeenCalled();
  });
});

describe("from a network that is not allowed (016)", () => {
  it.each([
    [
      "renewing",
      refresh,
      (api: ReturnType<typeof open>["api"]) => api.GET("/api/v1/admin/auth/me"),
    ],
    [
      "signing in",
      `${baseUrl}/api/v1/admin/auth/login`,
      (api: ReturnType<typeof open>["api"]) =>
        api.POST("/api/v1/admin/auth/login", { body: { email: "a@b.test", password: "x" } }),
    ],
  ])("says so when %s, and keeps the session", async (_name, url, call) => {
    serve({ [url]: () => problem(403, "ADDRESS_NOT_ALLOWED") });
    const { api } = open();

    await expect(call(api)).rejects.toMatchObject({ code: "ADDRESS_NOT_ALLOWED" });
    expect(onRefused).toHaveBeenCalledOnce();
    expect(onSignedOut).not.toHaveBeenCalled();
  });

  it("is not mistaken for a missing permission", async () => {
    serve({ [me]: () => problem(403, "FORBIDDEN") });
    const { api, session } = open();
    session.accept(signedIn("token"));

    await expect(api.GET("/api/v1/admin/auth/me")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(onRefused).not.toHaveBeenCalled();
  });

  it("puts its own page in the place of every other", async () => {
    serve({ [refresh]: () => problem(403, "ADDRESS_NOT_ALLOWED") });
    vi.stubGlobal("matchMedia", () => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    vi.stubGlobal(
      "IntersectionObserver",
      vi.fn(
        class {
          observe = vi.fn();
          unobserve = vi.fn();
          disconnect = vi.fn();
        },
      ),
    );
    function Page() {
      const { isError } = useApi().useQuery("get", "/api/v1/admin/auth/me");
      return <p>{isError ? "failed" : "page"}</p>;
    }
    render(
      <NextIntlClientProvider
        locale="ar"
        messages={{ dashboard: ar.dashboard }}
        timeZone="Africa/Cairo"
      >
        <SessionProvider baseUrl={baseUrl}>
          <Page />
        </SessionProvider>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText("page")).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "لا يمكن فتح لوحة التحكم من هذه الشبكة",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/^استخدمي شبكة المتجر/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "إعادة المحاولة" })).toBeInTheDocument();
    expect(screen.queryByText(/page|failed/)).toBeNull();
  });
});

describe("signing in and out", () => {
  it("a wrong password is not answered with a renewal", async () => {
    const login = `${baseUrl}/api/v1/admin/auth/login`;
    serve({ [login]: () => problem(401, "AUTH_INVALID_CREDENTIALS") });
    const { api } = open();

    await expect(
      api.POST("/api/v1/admin/auth/login", { body: { email: "a@b.test", password: "x" } }),
    ).rejects.toMatchObject({ code: "AUTH_INVALID_CREDENTIALS" });
    expect(network).toHaveBeenCalledOnce();
    expect(onSignedOut).not.toHaveBeenCalled();
  });

  it("uses the token from signing in, and keeps it out of browser storage", async () => {
    serve({ [me]: () => Response.json(profile) });
    const { api, session } = open();
    session.accept(signedIn("secret-token"));

    await api.GET("/api/v1/admin/auth/me");

    expect(callsTo(me).map(([request]) => tokenOf(request))).toEqual(["Bearer secret-token"]);
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain("secret-token");
    expect(document.cookie).not.toContain("secret-token");
  });

  it("forgets the token on sign-out", async () => {
    serve({ [`${baseUrl}/api/v1/admin/auth/logout`]: () => new Response(null, { status: 204 }) });
    const { session } = open();
    session.accept(signedIn("token"));

    await session.signOut();

    expect(onSignedOut).toHaveBeenCalledOnce();
    await session.fetch(new Request(me)).catch(() => undefined);
    expect(callsTo(me).map(([request]) => tokenOf(request))).not.toContain("Bearer token");
  });

  it("says so when signing out did not work", async () => {
    serve({ [`${baseUrl}/api/v1/admin/auth/logout`]: () => problem(500, "UNEXPECTED_ERROR") });
    const { session } = open();

    await expect(session.signOut()).rejects.toBeInstanceOf(ApiError);
    expect(onSignedOut).not.toHaveBeenCalled();
  });
});

it("the provider gives pages one session", () => {
  const seen = new Set<unknown>();
  function Page() {
    seen.add(useSession());
    return <p>page</p>;
  }
  const page = (
    <SessionProvider baseUrl={baseUrl}>
      <Page />
      <Page />
    </SessionProvider>
  );
  const { rerender } = render(page);
  rerender(page);

  expect(screen.getAllByText("page")).toHaveLength(2);
  expect(seen.size).toBe(1);
});

describe("the page to return to", () => {
  it("is kept with its filters", () => {
    expect(signInPath("ar", "/ar/orders?page=2")).toBe("/ar/login?next=%2Far%2Forders%3Fpage%3D2");
  });

  it("is left out for the home page", () => {
    expect(signInPath("en", "/en")).toBe("/en/login");
  });
});
