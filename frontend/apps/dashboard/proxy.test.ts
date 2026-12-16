// @vitest-environment node
import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { proxy } from "./proxy";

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
