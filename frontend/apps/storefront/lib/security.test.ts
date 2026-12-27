// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { shopHeaders } from "./security";

afterEach(() => vi.unstubAllEnvs());

const headers = (imagesAddress?: string) =>
  Object.fromEntries(shopHeaders(imagesAddress).map(({ key, value }) => [key, value]));
const policy = (imagesAddress?: string) =>
  Object.fromEntries(
    (headers(imagesAddress)["Content-Security-Policy"] ?? "").split("; ").map((directive) => {
      const [name = "", ...sources] = directive.split(" ");
      return [name, sources.join(" ")];
    }),
  );

it("lets in what the shop uses and nothing else", () => {
  expect(policy("https://images.test/shop")).toEqual({
    "default-src": "'self'",
    "script-src": "'self' 'unsafe-inline' https://challenges.cloudflare.com",
    "style-src": "'self' 'unsafe-inline'",
    "img-src": "'self' data: blob: https://images.test",
    "media-src": "'self' https:",
    "connect-src": "'self'",
    "frame-src": "https://challenges.cloudflare.com",
    "object-src": "'none'",
    "base-uri": "'self'",
    "form-action": "'self'",
    "frame-ancestors": "'none'",
  });
});

it("names no place for pictures when none is set", () => {
  expect(policy()["img-src"]).toBe("'self' data: blob:");
  expect(policy("")["img-src"]).toBe("'self' data: blob:");
});

it("says how to treat the answer itself", () => {
  expect(headers()).toMatchObject({
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  });
});

it("allows eval only on a developer's machine, where React needs it", () => {
  expect(policy()["script-src"]).not.toContain("unsafe-eval");
  vi.stubEnv("NODE_ENV", "development");
  expect(policy()["script-src"]).toContain("'unsafe-eval'");
});
