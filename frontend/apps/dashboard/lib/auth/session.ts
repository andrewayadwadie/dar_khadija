import { ApiError, type components } from "@dar-khadija/api-client";

export type SignInResponse = components["schemas"]["SignInResponse"];
type AccessToken = components["schemas"]["AccessTokenResponse"];

const ADMIN = "/api/v1/admin/";
const AUTH = `${ADMIN}auth`;

/** A 401 from these is an answer about what was typed, or about the cookie: never about the token. */
const WITHOUT_TOKEN = ["/login", "/2fa", "/password/first", "/refresh", "/logout"].map(
  (path) => AUTH + path,
);

/** Also used before the first session, when a sign-in waits for the setup. */
const SETUP = ["/2fa/setup", "/2fa/confirm"].map((path) => AUTH + path);

/** A sign-in that needs one more step. */
export interface UnfinishedSignIn {
  step: SignInResponse["step"];
  challengeToken: string;
  email: string;
  /** The page to open at the end. */
  returnTo: string;
}

interface Options {
  baseUrl: string;
  /** Called when there is no session any more. */
  onSignedOut: () => void;
  /** Called when the server does not answer admins in this network (016). */
  onRefused: () => void;
}

/**
 * The signed-in admin's access token. It is kept in memory only, so a reload starts without one and
 * renews it from the HttpOnly cookie.
 */
export function createSession({ baseUrl, onSignedOut, onRefused }: Options) {
  let token: string | null = null;
  let renewal: Promise<void> | null = null;
  let unfinished: UnfinishedSignIn | null = null;

  const post = (path: string) =>
    new Request(new URL(baseUrl + AUTH + path, window.location.origin), {
      method: "POST",
      credentials: "include",
    });

  async function send(request: Request) {
    const response = await sendAsIs(request);
    if (response.status === 403) {
      const { code } = await ApiError.fromResponse(response.clone());
      if (code === "ADDRESS_NOT_ALLOWED") onRefused();
    }
    return response;
  }

  function end() {
    token = null;
    onSignedOut();
  }

  async function requestToken() {
    const response = await send(post("/refresh"));
    if (response.status === 401) end();
    if (!response.ok) throw await ApiError.fromResponse(response);
    token = ((await response.json()) as AccessToken).accessToken;
  }

  /** Calls that need a new token at the same moment share one renewal. */
  function renew() {
    renewal ??= inTurn(requestToken).finally(() => {
      renewal = null;
    });
    return renewal;
  }

  /** Adds the token to a call. When it has expired, renews it and sends the call once more. */
  async function fetchWithToken(request: Request): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith(ADMIN) || WITHOUT_TOKEN.includes(pathname)) return send(request);

    const signingIn = token === null && unfinished?.step === "TwoFactorSetup";
    if (signingIn && SETUP.includes(pathname)) return send(request);

    const renewed = token === null;
    if (renewed) await renew();

    const used = token;
    const response = await send(withToken(request.clone(), used));
    if (response.status !== 401 || renewed) return response;

    // Another call may have renewed it while this one was on its way.
    if (token === used) await renew();
    return send(withToken(request, token));
  }

  async function signOutWith(path: string) {
    const response = await fetchWithToken(post(path));
    if (!response.ok) throw await ApiError.fromResponse(response);
    end();
  }

  return {
    fetch: fetchWithToken,
    /** Takes the token from a finished sign-in. Any other step has none. */
    accept(response: SignInResponse) {
      token = response.accessToken;
    },
    /** Kept in memory only, so a reload starts the sign-in again. */
    unfinishedSignIn: () => unfinished,
    setUnfinishedSignIn(next: UnfinishedSignIn | null) {
      unfinished = next;
    },
    signOut: () => signOutWith("/logout"),
    signOutEverywhere: () => signOutWith("/logout-all"),
  };
}

export type Session = ReturnType<typeof createSession>;

async function sendAsIs(request: Request) {
  try {
    return await fetch(request);
  } catch (error) {
    throw ApiError.fromNetwork(error);
  }
}

function withToken(request: Request, token: string | null) {
  if (token) request.headers.set("Authorization", `Bearer ${token}`);
  return request;
}

/** Tabs share the refresh cookie, and it changes with every use, so they renew one after another. */
async function inTurn(work: () => Promise<void>) {
  // Missing only on pages without HTTPS. The API then forgives two renewals at the same moment.
  const locks = navigator.locks as LockManager | undefined;
  await (locks ? locks.request("dk-admin-refresh", work) : work());
}
