import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { returnFromSignIn, signInHere } from "./returnPath";
import { firstStep, restoreStep, saveStep, type SignInStep } from "./signInSteps";

afterEach(() => vi.unstubAllGlobals());

describe("the way back", () => {
  const replace = vi.fn();
  const at = (address: string) => {
    const { pathname, search, hash } = new URL(address, "https://shop.example");
    vi.stubGlobal("location", { pathname, search, hash, replace });
  };
  beforeEach(() => replace.mockReset());

  it("remembers the page with the colour she chose", () => {
    at("/ar/products/abaya?color=black&size=m#reviews");
    const signIn = signInHere("ar");
    expect(signIn).toMatch(/^\/ar\/login\?returnTo=/);
    at(signIn);
    returnFromSignIn("ar");
    expect(replace).toHaveBeenCalledWith("/ar/products/abaya?color=black&size=m#reviews");
  });

  it("stays the same when she presses the link on the sign-in page itself", () => {
    at("/en/login?returnTo=%2Fen%2Fcart");
    expect(signInHere("en")).toBe("/en/login?returnTo=%2Fen%2Fcart");
  });

  it.each([
    "/ar/login",
    "/ar/login?returnTo=https%3A%2F%2Fevil.example",
    "/ar/login?returnTo=%2F%2Fevil.example",
    "/ar/login?returnTo=%2Far%2Flogin",
    "/ar/login?returnTo=%2Fen%2Flogin%3FreturnTo%3Dx",
  ])("leads home from %s", (address) => {
    at(address);
    returnFromSignIn("ar");
    expect(replace).toHaveBeenCalledWith("/ar");
  });
});

describe("the step kept in the tab", () => {
  const code: SignInStep = {
    step: "code",
    phone: "1012345678",
    challengeId: "first",
    resendAt: 1,
    expiresAt: 2,
  };
  const profile: SignInStep = { step: "profile", phone: "1012345678", registrationToken: "ticket" };
  beforeEach(() => sessionStorage.clear());

  it.each([code, profile])("comes back: %o", (step) => {
    saveStep(step);
    expect(restoreStep()).toEqual(step);
    saveStep(firstStep);
    expect(sessionStorage).toHaveLength(0);
  });

  it.each([
    "nonsense",
    "null",
    "[]",
    '{"step":"admin","phone":"1"}',
    '{"step":"code","phone":"1","challengeId":"x","resendAt":"soon","expiresAt":2}',
    '{"step":"profile","phone":"1"}',
  ])("is not taken from %s", (kept) => {
    sessionStorage.setItem("dk-sign-in", kept);
    expect(restoreStep()).toBe(firstStep);
  });

  it("is given up quietly where the browser keeps nothing", () => {
    const refuse = () => {
      throw new DOMException("refused", "SecurityError");
    };
    vi.stubGlobal("sessionStorage", { getItem: refuse, setItem: refuse, removeItem: refuse });
    expect(restoreStep()).toBe(firstStep);
    expect(() => saveStep(code)).not.toThrow();
  });
});
