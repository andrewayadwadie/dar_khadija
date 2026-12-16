import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ApiError, ApiProvider, createApi, usePing } from "./index";

const baseUrl = "https://api.test";
const fetchMock = vi.fn<(request: Request) => Promise<Response>>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

function respond(status: number, body: unknown, type = "application/json") {
  fetchMock.mockImplementation(async () =>
    typeof body === "string"
      ? new Response(body, { status, headers: { "Content-Type": type } })
      : Response.json(body, { status, headers: { "Content-Type": type } }),
  );
}

function wrapper({ children }: { children: ReactNode }) {
  return <ApiProvider baseUrl={baseUrl}>{children}</ApiProvider>;
}

const ping = () => createApi(baseUrl).GET("/api/v1/ping");

test("returns typed data from the configured address", async () => {
  respond(200, { version: "1.2.3", time: "2026-12-15T10:00:00Z" });

  const { data } = await ping();

  expect(data?.version).toBe("1.2.3");
  expect(fetchMock.mock.calls[0]?.[0].url).toBe(`${baseUrl}/api/v1/ping`);
});

test("turns a problem response into an ApiError with its code", async () => {
  respond(
    400,
    {
      title: "Bad Request",
      status: 400,
      code: "VALIDATION_FAILED",
      traceId: "abc",
      errors: { phone: ["Required."] },
    },
    "application/problem+json",
  );

  const error = await ping().catch((reason: unknown) => reason);

  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({
    code: "VALIDATION_FAILED",
    status: 400,
    traceId: "abc",
    errors: { phone: ["Required."] },
  });
});

test("keeps the end of a lockout", async () => {
  const lockoutEndsAt = "2026-12-15T08:45:01Z";
  respond(429, {
    title: "Locked",
    status: 429,
    code: "AUTH_LOCKED",
    traceId: "abc",
    lockoutEndsAt,
  });

  await expect(ping()).rejects.toMatchObject({ code: "AUTH_LOCKED", lockoutEndsAt });
});

test.each([
  ["a page from a proxy", "<h1>Bad gateway</h1>", "text/html"],
  ["unrelated JSON", { hello: "world" }, "application/json"],
])("gives %s the generic code", async (_, body, type) => {
  respond(502, body, type);

  await expect(ping()).rejects.toMatchObject({ code: "UNEXPECTED_ERROR", status: 502 });
});

test("reports an unreachable API as NETWORK_ERROR", async () => {
  fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

  await expect(ping()).rejects.toMatchObject({ code: "NETWORK_ERROR", status: 0 });
});

test("usePing reads the version", async () => {
  respond(200, { version: "1.2.3", time: "2026-12-15T10:00:00Z" });

  const { result } = renderHook(usePing, { wrapper });

  await waitFor(() => expect(result.current.data?.version).toBe("1.2.3"));
});

test("usePing exposes the error code and does not retry a refused request", async () => {
  respond(403, { title: "Forbidden", status: 403, code: "FORBIDDEN", traceId: "abc" });

  const { result } = renderHook(usePing, { wrapper });

  await waitFor(() => expect(result.current.error?.code).toBe("FORBIDDEN"));
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("hooks explain a missing provider", () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);

  expect(() => renderHook(usePing)).toThrow(/ApiProvider/);
});
