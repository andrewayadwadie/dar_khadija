import { describe, expect, it } from "vitest";
import { safeReturnPath } from "./returnPath";

const isSignIn = (path: string) => path === "/ar/login";

describe("safeReturnPath", () => {
  it.each(["/ar/orders?page=2", "/en", "/en/settings/admins#top"])("accepts %s", (path) => {
    expect(safeReturnPath(path, "ar", isSignIn)).toBe(path);
  });

  it.each([
    null,
    "",
    "https://evil.test/ar",
    "//evil.test/ar",
    "/\\evil.test/ar",
    "/ar/../\\evil.test",
    "/\t/evil.test",
    "/ar/..//evil.test",
    "javascript:alert(1)",
    "ar/orders",
    "/fr/orders",
    "/api/v1/ping",
    "/ar/login?next=/ar/login",
  ])("answers %j with the home page", (path) => {
    expect(safeReturnPath(path, "ar", isSignIn)).toBe("/ar");
  });
});
