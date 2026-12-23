import { type BrowserContext, expect } from "@playwright/test";

export const storefront = process.env.HOME_STOREFRONT_URL ?? "http://localhost:3000";

/** The API of a test run is started with this code (Otp__FixedCode), so no message is sent. */
export const CODE = "482913";

/** One code a minute goes to a phone, and no setting shortens it. */
export const NEXT_CODE = { intervals: [5000], timeout: 75_000 };

let phones = 0;
/** A number that no earlier run has used, as she types it after +20. */
export const newPhone = () =>
  `1${phones++ % 3}${(Date.now() + phones * 1009).toString().slice(-8)}`;

/** The lists of this browser's shopper as the server has them. */
export const lists = async (context: BrowserContext) =>
  (await context.request.get(`${storefront}/api/v1/shopper`)).json();

export const cookieNames = async (context: BrowserContext) =>
  (await context.cookies([storefront, `${storefront}/api/v1`, `${storefront}/api/v1/auth`])).map(
    (cookie) => cookie.name,
  );

const post = (context: BrowserContext, path: string, data: object) =>
  context.request.post(`${storefront}/api/v1/auth/${path}`, { data });

/** Proves the phone without the screens. The answer says whether she has signed in or is new. */
async function provePhone(context: BrowserContext, phone: string) {
  let challengeId = "";
  await expect(async () => {
    const sent = await post(context, "otp/send", { phone, locale: "Ar" });
    expect(sent.ok(), await sent.text()).toBe(true);
    ({ challengeId } = (await sent.json()) as { challengeId: string });
  }).toPass(NEXT_CODE);
  const verified = await post(context, "otp/verify", { challengeId, code: CODE });
  expect(verified.ok(), await verified.text()).toBe(true);
  return (await verified.json()) as { status: string; registrationToken: string | null };
}

/** Makes a new customer who is signed in to this browser. */
export async function registerCustomer(context: BrowserContext, phone: string, fullName: string) {
  const { status, registrationToken } = await provePhone(context, phone);
  expect(status).toBe("registrationRequired");
  const registered = await post(context, "register", {
    registrationToken,
    fullName,
    dateOfBirth: "2000-02-14",
    gender: "Female",
    email: null,
    agreedToTerms: true,
    locale: "Ar",
  });
  expect(registered.ok(), await registered.text()).toBe(true);
}

/** Signs a customer in to this browser. */
export async function signInCustomer(context: BrowserContext, phone: string) {
  expect((await provePhone(context, phone)).status).toBe("signedIn");
}
