import { ApiError, createApi } from "@dar-khadija/api-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendWithRenewal } from "./renewSession";

type Renewal = "renewed" | "refused" | "offline" | "down";

/** The API with one session: calls are refused until it is renewed, or until it is known to be over. */
let session: "expired" | "valid" | "none";
let nextRenewal: Renewal;
let calls: { call: string; body: string; as: string }[];
/** Keeps the answers to these calls back until they are let go. */
let held: Map<string, Promise<void>>;

const problem = (status: number, code: string) =>
  Response.json({ title: "Refused", traceId: "t", status, code }, { status });

beforeEach(() => {
  [session, nextRenewal, calls, held] = ["expired", "renewed", [], new Map()];
  vi.stubGlobal("fetch", async (input: Request | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const call = `${request.method} ${new URL(request.url).pathname.replace("/api/v1", "")}`;
    const as = session;
    calls.push({ call, body: await request.text(), as });
    if (call !== "POST /auth/refresh") {
      await held.get(call);
      return as === "expired" ? problem(401, "SESSION_ENDED") : Response.json({ as });
    }
    await Promise.resolve();
    if (nextRenewal === "offline") throw new TypeError("Failed to fetch");
    if (nextRenewal === "down") return problem(503, "SERVICE_UNAVAILABLE");
    session = nextRenewal === "renewed" ? "valid" : "none";
    return nextRenewal === "renewed"
      ? new Response(null, { status: 204 })
      : problem(401, "SESSION_ENDED");
  });
});
afterEach(() => vi.unstubAllGlobals());

const signedOut = vi.fn();
beforeEach(() => signedOut.mockReset());
const api = () => createApi("http://localhost:3000", sendWithRenewal(signedOut));
const log = () => calls.map(({ call }) => call);

function hold(call: string) {
  let release = () => {};
  held.set(call, new Promise((resolve) => (release = resolve)));
  return () => release();
}

it("lets a call through while the session is valid", async () => {
  session = "valid";
  await api().GET("/api/v1/shopper");
  expect(log()).toEqual(["GET /shopper"]);
});

it("renews an ended session and sends the call again, with what it carried", async () => {
  const body = { variantId: 8, quantity: 2, atLeast: false };
  const { data } = await api().POST("/api/v1/cart/items", { body });
  expect(data).toEqual({ as: "valid" });
  expect(calls).toEqual([
    { call: "POST /cart/items", body: JSON.stringify(body), as: "expired" },
    { call: "POST /auth/refresh", body: "", as: "expired" },
    { call: "POST /cart/items", body: JSON.stringify(body), as: "valid" },
  ]);
  expect(signedOut).not.toHaveBeenCalled();
});

describe("many calls at once", () => {
  it("share one renewal, also between two clients", async () => {
    await Promise.all([
      api().GET("/api/v1/shopper"),
      api().GET("/api/v1/cart"),
      api().GET("/api/v1/favorites"),
    ]);
    expect(log().filter((call) => call === "POST /auth/refresh")).toHaveLength(1);
    expect(calls.filter(({ as }) => as === "valid")).toHaveLength(3);
  });

  it("do not renew again for an answer that arrives after the renewal", async () => {
    const release = hold("GET /cart");
    const late = api().GET("/api/v1/cart");
    await api().GET("/api/v1/shopper");
    held.clear();
    release();
    expect((await late).data).toEqual({ as: "valid" });
    expect(log().filter((call) => call === "POST /auth/refresh")).toHaveLength(1);
  });
});

it("renews again when the next access token has ended", async () => {
  const client = api();
  await client.GET("/api/v1/shopper");
  session = "expired";
  await client.GET("/api/v1/shopper");
  expect(log().filter((call) => call === "POST /auth/refresh")).toHaveLength(2);
});

it("repeats the call as a guest when the sign-in is over, and says so", async () => {
  nextRenewal = "refused";
  const { data } = await api().GET("/api/v1/shopper");
  expect(data).toEqual({ as: "none" });
  expect(signedOut).toHaveBeenCalledOnce();
});

it.each([
  ["offline", "NETWORK_ERROR"],
  ["down", "SERVICE_UNAVAILABLE"],
] as const)("signs nobody out while the API is %s", async (state, code) => {
  nextRenewal = state;
  const failed = await api()
    .GET("/api/v1/shopper")
    .catch((error: unknown) => error);
  expect(failed).toBeInstanceOf(ApiError);
  expect(failed).toMatchObject({ code });
  expect(log()).toEqual(["GET /shopper", "POST /auth/refresh"]);
  expect(signedOut).not.toHaveBeenCalled();

  nextRenewal = "renewed"; // The next call tries again.
  expect((await api().GET("/api/v1/shopper")).data).toEqual({ as: "valid" });
});
