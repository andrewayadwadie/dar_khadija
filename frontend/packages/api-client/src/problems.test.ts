// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { reportServerProblem } from "./problems";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("sends an error of a website's server to the API with the shared secret", async () => {
  vi.stubEnv("API_URL", "http://api:8080");
  vi.stubEnv("REVALIDATION_SECRET", "shared");
  vi.stubEnv("RELEASE", "abc123");
  const send = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", send);

  await reportServerProblem("Dashboard", new Error("No page"), "/[locale]/orders/[id]");

  const [address, request] = send.mock.calls[0] ?? [];
  expect(String(address)).toBe("http://api:8080/api/v1/problems");
  expect(request?.headers).toMatchObject({ "X-Dk-Storefront-Secret": "shared" });
  expect(JSON.parse(String(request?.body))).toMatchObject({
    app: "Dashboard",
    kind: "Server",
    message: "Error: No page",
    page: "/[locale]/orders/[id]",
    release: "abc123",
  });
});

it("minds nothing when the API is away", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
  await expect(reportServerProblem("Storefront", "x", "/")).resolves.toBeUndefined();
});
