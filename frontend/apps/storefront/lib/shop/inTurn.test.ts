import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fakeShopApi, refusals } from "./fakeShopApi";
import { createTurns } from "./inTurn";

let api: ReturnType<typeof fakeShopApi>;
beforeEach(() => {
  api = fakeShopApi();
});
afterEach(() => vi.unstubAllGlobals());

const read = (inTurn: ReturnType<typeof createTurns>) =>
  inTurn((client) => client.GET("/api/v1/shopper"));
const save = (inTurn: ReturnType<typeof createTurns>, productId: number) =>
  inTurn((client) =>
    client.PUT("/api/v1/favorites/{productId}", { params: { path: { productId } } }),
  );

it("sends a call only when the one before it has its answer", async () => {
  const release = api.hold("PUT /favorites/7");
  const inTurn = createTurns(vi.fn());
  const calls = [save(inTurn, 7), read(inTurn)];
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(api.log()).toEqual(["PUT /favorites/7"]);
  release();
  await Promise.all(calls);
  expect(api.log()).toEqual(["PUT /favorites/7", "GET /shopper"]);
});

it("goes on after a refused call, and tells only the one who made it", async () => {
  api.refuse("PUT /favorites/7", refusals.favouritesFull);
  const inTurn = createTurns(vi.fn());
  const [refused, answered] = await Promise.allSettled([save(inTurn, 7), read(inTurn)]);
  expect(refused).toMatchObject({ status: "rejected", reason: { code: "FAVORITES_LIMIT" } });
  expect(answered.status).toBe("fulfilled");
});

it("says when a call found that her sign-in is over", async () => {
  api.refuse("GET /shopper", refusals.sessionEnded);
  api.refuse("POST /auth/refresh", refusals.sessionEnded);
  const onSignedOut = vi.fn();
  await read(createTurns(onSignedOut));
  expect(onSignedOut).toHaveBeenCalledOnce();
});
