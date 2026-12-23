import { ApiError, type SendRequest } from "@dar-khadija/api-client";

/** The renewal under way, or the last one. False when her sign-in is over. One for the whole page. */
let renewal: Promise<boolean> | undefined;
let isRenewing = false;

async function renew() {
  const url = new URL("/api/v1/auth/refresh", window.location.origin);
  const response = await fetch(new Request(url, { method: "POST", cache: "no-store" }));
  if (response.status === 401) return false;
  // Nothing is known about her session, so she stays signed in and the call that needed it fails.
  if (!response.ok) throw await ApiError.fromResponse(response);
  return true;
}

/**
 * Sends the calls of a shopper who may be signed in (010). Her access token lives 15 minutes; when it has ended the
 * API answers 401, and only then. The session is renewed once for all calls that wait for it, and each is sent
 * again. After a refused renewal the cookies are gone, so that second call is a guest's.
 */
export function sendWithRenewal(onSignedOut?: () => void): SendRequest {
  return async (request) => {
    const known = renewal;
    const response = await fetch(request.clone());
    if (response.status !== 401) return response;

    // Unless another call has renewed it while this one was on its way.
    if (renewal === known && !isRenewing) {
      isRenewing = true;
      renewal = renew().finally(() => (isRenewing = false));
    }
    if (!(await renewal)) onSignedOut?.();
    return fetch(request);
  };
}
