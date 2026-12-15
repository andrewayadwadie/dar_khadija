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
