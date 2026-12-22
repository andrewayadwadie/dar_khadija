import { afterEach, expect, it, vi } from "vitest";
import { validateLine } from "./validateLine";

afterEach(() => vi.unstubAllGlobals());

function answer(status: number, code?: string) {
  const request = vi.fn<(input: Request) => Promise<Response>>(async () =>
    code
      ? Response.json({ title: code, status, code, traceId: "t" }, { status })
      : new Response(null, { status }),
  );
  vi.stubGlobal("fetch", request);
  return request;
}

it("posts the line's total, uncached, and approves on 204", async () => {
  const request = answer(204);
  expect(await validateLine(7, 11, 3)).toBe("approved");
  const [sent] = request.mock.calls[0] ?? [];
  if (!sent) throw new Error("Nothing was sent");
  expect(sent.method).toBe("POST");
  expect(new URL(sent.url).pathname).toBe("/api/v1/products/7/variants/validate-add");
  expect(sent.cache).toBe("no-store");
  expect(await sent.json()).toEqual({ variantId: 11, lineQuantity: 3 });
});

it.each([
  [409, "OUT_OF_STOCK", "refused"],
  [400, "VALIDATION_FAILED", "refused"],
  [404, "PRODUCT_NOT_FOUND", "gone"],
] as const)("answers %s %s as %s", async (status, code, verdict) => {
  answer(status, code);
  expect(await validateLine(7, 11, 3)).toBe(verdict);
});

it("throws when the check cannot be made", async () => {
  answer(500, "UNEXPECTED_ERROR");
  await expect(validateLine(7, 11, 3)).rejects.toThrow();
  answer(502);
  await expect(validateLine(7, 11, 3)).rejects.toThrow();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))),
  );
  await expect(validateLine(7, 11, 3)).rejects.toThrow();
});
