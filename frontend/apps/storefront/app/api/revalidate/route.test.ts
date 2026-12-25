// @vitest-environment node
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const revalidateTag = vi.hoisted(() => vi.fn());
vi.mock("next/cache", () => ({ revalidateTag }));

const secret = "a-secret-for-this-test";
const now = new Date("2026-12-16T10:00:00Z");
const seconds = (date: Date) => Math.floor(date.getTime() / 1000);

interface Call {
  body?: string;
  timestamp?: string;
  signedWith?: string;
  signature?: string;
}

/** Signed as StorefrontRevalidator.cs does it. */
function call({
  body = JSON.stringify({ tags: ["settings"] }),
  timestamp = String(seconds(now)),
  signedWith = secret,
  signature = createHmac("sha256", signedWith).update(`${timestamp}.${body}`).digest("hex"),
}: Call = {}) {
  return POST(
    new Request("http://localhost:3000/api/revalidate", {
      method: "POST",
      body,
      headers: { "X-Dk-Timestamp": timestamp, "X-Dk-Signature": signature },
    }),
  );
}

beforeEach(() => {
  vi.useFakeTimers({ now });
  vi.stubEnv("REVALIDATION_SECRET", secret);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  revalidateTag.mockReset();
});

describe("a signed call", () => {
  it("expires the tag at once, without serving the old copy again", async () => {
    expect((await call()).status).toBe(204);

    expect(revalidateTag.mock.calls).toEqual([["settings", { expire: 0 }]]);
  });

  it("accepts every tag that the store uses", async () => {
    const tags = [
      "settings",
      "home",
      "content:about",
      "content:returns",
      "content:delivery",
      "content:privacy",
      "content:terms",
      "catalog",
      "best-sellers",
      "reviews",
      "category:7",
      "product:1234",
    ];

    expect((await call({ body: JSON.stringify({ tags }) })).status).toBe(204);

    expect(revalidateTag.mock.calls.map(([tag]) => tag)).toEqual(tags);
  });

  it.each([4 * 60, -4 * 60])("allows clocks that differ by %s seconds", async (difference) => {
    const timestamp = String(seconds(now) + difference);
    expect((await call({ timestamp })).status).toBe(204);
  });
});

describe("a call that is not from our API", () => {
  it.each<[string, Call]>([
    ["signed with another secret", { signedWith: "another" }],
    ["without a signature", { signature: "" }],
    ["with a signature of another length", { signature: "abcd" }],
    ["with a signature that is not hexadecimal", { signature: "z".repeat(64) }],
    ["too old", { timestamp: String(seconds(now) - 6 * 60) }],
    ["from the future", { timestamp: String(seconds(now) + 6 * 60) }],
    ["without a real time", { timestamp: "soon" }],
  ])("is refused: %s", async (_name, options) => {
    expect((await call(options)).status).toBe(401);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("is refused when the body was changed after signing", async () => {
    const timestamp = String(seconds(now));
    const signature = createHmac("sha256", secret)
      .update(`${timestamp}.{"tags":["home"]}`)
      .digest("hex");

    expect((await call({ timestamp, signature })).status).toBe(401);
  });

  it("is refused while no secret is set, even when signed with an empty one", async () => {
    vi.stubEnv("REVALIDATION_SECRET", "");

    expect((await call({ signedWith: "" })).status).toBe(401);
  });
});

describe("a signed call with a wrong body", () => {
  it.each([
    ["an unknown tag", { tags: ["settings", "everything"] }],
    ["an unknown page", { tags: ["content:contact"] }],
    ["a category that is not an id", { tags: ["category:dresses"] }],
    ["a product id of zero", { tags: ["product:0"] }],
    ["a product id with a leading zero", { tags: ["product:012"] }],
    ["a product without an id", { tags: ["product:"] }],
    ["a negative category id", { tags: ["category:-3"] }],
    ["no tags", { tags: [] }],
    ["no list", { tags: "settings" }],
    ["nothing", null],
  ])("clears nothing: %s", async (_name, body) => {
    expect((await call({ body: JSON.stringify(body) })).status).toBe(400);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("clears nothing when it is not JSON", async () => {
    expect((await call({ body: "tags=settings" })).status).toBe(400);
  });
});
