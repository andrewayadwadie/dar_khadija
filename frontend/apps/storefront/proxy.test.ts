// @vitest-environment node
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { config, proxy } from "./proxy";

function open(path: string, headers: Record<string, string> = {}) {
  return proxy(new NextRequest(`http://localhost:3000${path}`, { headers }));
}

describe("/", () => {
  it.each([
    ["no saved choice", {}, "/ar"],
    ["an English browser", { "accept-language": "en-US,en;q=0.9" }, "/ar"],
    ["saved Arabic", { cookie: "dk-locale=ar" }, "/ar"],
    ["saved English", { cookie: "dk-locale=en" }, "/en"],
    [
      "saved English in an Arabic browser",
      { cookie: "dk-locale=en", "accept-language": "ar" },
      "/en",
    ],
    ["an invalid choice", { cookie: "dk-locale=fr" }, "/ar"],
    ["the dashboard's choice", { cookie: "dk-admin-locale=en" }, "/ar"],
  ])("with %s", (_name, headers, target) => {
    const response = open("/", headers as Record<string, string>);

    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location") ?? "").pathname).toBe(target);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("keeps the query string, so campaign links still work", () => {
    expect(open("/?utm_source=ig").headers.get("location")).toBe(
      "http://localhost:3000/ar?utm_source=ig",
    );
  });

  it("is not cached, because the answer depends on the visitor", () => {
    expect(open("/").headers.get("cache-control")).toBe("no-store");
  });
});

describe("an address with a language", () => {
  it.each(["/ar", "/en", "/en/c/abayas?sort=new"])("%s goes to its page", (path) => {
    const response = open(path, { cookie: "dk-locale=ar" });

    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("passes the language on to the 404 page", () => {
    const response = open("/en/nothing-here");
    expect(response.headers.get("x-middleware-request-x-dk-locale")).toBe("en");
  });
});

describe("an address without a supported language", () => {
  it.each(["/fr", "/fr/dresses", "/dresses", "/art"])("%s gets the Arabic 404 page", (path) => {
    const response = open(path, { cookie: "dk-locale=en" });

    expect(response.headers.get("x-middleware-rewrite")).toBe(
      "http://localhost:3000/ar/-/not-found",
    );
    expect(response.headers.get("x-middleware-request-x-dk-locale")).toBe("ar");
  });
});

describe("her account and the checkout", () => {
  it.each([
    ["/ar/account", "/ar/login?returnTo=%2Far%2Faccount"],
    ["/ar/checkout", "/ar/login?returnTo=%2Far%2Fcheckout"],
    [
      "/en/checkout/success/DK-261223-0007",
      "/en/login?returnTo=%2Fen%2Fcheckout%2Fsuccess%2FDK-261223-0007",
    ],
    [
      "/en/account/addresses?from=bag",
      "/en/login?returnTo=%2Fen%2Faccount%2Faddresses%3Ffrom%3Dbag",
    ],
  ])("%s asks a visitor to sign in first, and brings her back", (path, target) => {
    const response = open(path, { cookie: "guest_id=1" });

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(`http://localhost:3000${target}`);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  it.each(["/ar/account", "/en/account/orders", "/ar/checkout"])(
    "%s opens for a customer",
    (path) => {
      const response = open(path, { cookie: "dk_session=1" });

      expect(response.headers.get("x-middleware-next")).toBe("1");
    },
  );

  it.each(["/ar/accounts", "/ar/c/checkout", "/ar/login"])("%s is not part of it", (path) => {
    expect(open(path).headers.get("x-middleware-next")).toBe("1");
  });
});

describe("the addresses it looks at", () => {
  const matches = (path: string) => new RegExp(`^${config.matcher[0]}$`).test(path);

  it.each(["/", "/ar", "/api-design", "/en/api/x"])("includes %s", (path) => {
    expect(matches(path)).toBe(true);
  });

  it.each([
    "/api/revalidate",
    "/_next/static/a.js",
    "/health",
    "/sitemap.xml",
    "/sitemap/pages.xml",
    "/robots.txt",
    "/share.jpg",
  ])("leaves %s alone", (path) => {
    expect(matches(path)).toBe(false);
  });
});
