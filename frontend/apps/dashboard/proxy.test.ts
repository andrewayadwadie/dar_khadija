// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { proxy } from "./proxy";

afterEach(() => vi.unstubAllEnvs());

// The rules themselves are tested in the storefront, which uses the same function.
it.each([
  ["its own saved choice", "dk-admin-locale=en", "/en"],
  ["the storefront's choice", "dk-locale=en", "/ar"],
])("/ with %s", (_name, cookie, target) => {
  const response = proxy(new NextRequest("http://localhost:3001/", { headers: { cookie } }));

  expect(response.status).toBe(307);
  expect(new URL(response.headers.get("location") ?? "").pathname).toBe(target);
});

const open = (path: string, cookie = "") =>
  proxy(new NextRequest(`http://localhost:3001${path}`, { headers: { cookie } }));

it.each([
  ["/ar", "/ar/login"],
  ["/en", "/en/login"],
  ["/en/orders?page=2", "/en/login?next=%2Fen%2Forders%3Fpage%3D2"],
])("%s without a session goes to sign-in", (path, target) => {
  const response = open(path);

  expect(response.status).toBe(307);
  expect(response.headers.get("location")).toBe(`http://localhost:3001${target}`);
  expect(response.headers.get("cache-control")).toBe("no-store");
});

it.each(["/ar/login", "/en/two-factor", "/ar/two-factor-setup", "/ar/change-password"])(
  "%s opens without a session",
  (path) => {
    expect(open(path).headers.get("location")).toBeNull();
  },
);

it("pages open with a session", () => {
  expect(open("/ar/orders", "dk_admin_session=1").headers.get("location")).toBeNull();
});

const policyOf = (response: Response) => response.headers.get("content-security-policy") ?? "";
const sourcesOf = (policy: string, directive: string) =>
  policy
    .split("; ")
    .find((each) => each.startsWith(`${directive} `))
    ?.split(" ")
    .slice(1);
const nonceOf = (policy: string) => /'nonce-([\w+/=]+)'/.exec(policy)?.[1];

it("runs only scripts that carry this page's own word (016)", () => {
  const policy = policyOf(open("/ar/login"));

  expect(sourcesOf(policy, "script-src")).toEqual([
    "'self'",
    `'nonce-${nonceOf(policy)}'`,
    "'strict-dynamic'",
  ]);
  expect(nonceOf(policy)?.length).toBeGreaterThan(20);
  expect(nonceOf(policyOf(open("/ar/login")))).not.toBe(nonceOf(policy));
});

it.each([
  ["a page", "/ar/login", ""],
  ["a page behind the sign-in", "/ar/orders", "dk_admin_session=1"],
  ["a page that does not exist", "/nowhere", ""],
])("tells Next.js the word of %s, whatever the browser sent", (_name, path, cookie) => {
  const response = proxy(
    new NextRequest(`http://localhost:3001${path}`, {
      headers: { cookie, "x-nonce": "hers", "content-security-policy": "script-src 'nonce-hers'" },
    }),
  );
  const policy = policyOf(response);

  // How a proxy hands changed request headers to the page.
  expect(response.headers.get("x-middleware-request-x-nonce")).toBe(nonceOf(policy));
  expect(response.headers.get("x-middleware-request-content-security-policy")).toBe(policy);
  expect(policy).not.toContain("hers");
});

it.each(["/", "/ar", "/ar/login", "/nowhere"])("%s cannot be shown in a frame", (path) => {
  expect(sourcesOf(policyOf(open(path)), "frame-ancestors")).toEqual(["'none'"]);
});

it("shows pictures from where the shop keeps them, as set when it starts", () => {
  vi.stubEnv("IMAGES_ADDRESS", "https://images.test/shop/");

  expect(sourcesOf(policyOf(open("/ar/login")), "img-src")).toEqual([
    "'self'",
    "data:",
    "blob:",
    "https://images.test",
  ]);
});
