import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useSearchSuggest } from "./useSearchSuggest";

let network: ReturnType<typeof vi.fn<(request: Request) => Promise<Response>>>;
/** The answers still to come, by the text they are for. */
let waiting: Map<string, () => void>;

const asked = () =>
  network.mock.calls.map(([request]) => new URL(request.url).searchParams.get("q"));

beforeEach(() => {
  vi.useFakeTimers();
  waiting = new Map();
  network = vi.fn((request) => {
    const q = new URL(request.url).searchParams.get("q") ?? "";
    return new Promise((resolve) => {
      waiting.set(q, () =>
        resolve(
          Response.json({
            products: [],
            categories: [{ slug: "a", name: q }],
            popular: [],
            didYouMean: null,
          }),
        ),
      );
    });
  });
  vi.stubGlobal("fetch", (request: Request) => network(request));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
async function answer(text: string) {
  waiting.get(text)?.();
  await wait(1);
}

function open(text: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(({ typed }: { typed: string }) => useSearchSuggest(typed, "ar"), {
    initialProps: { typed: text },
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

it("asks once she stops typing for 300 ms", async () => {
  const { rerender } = open("");
  await answer("");
  for (const typed of ["فس", "فست", "فستا", "فستان"]) {
    rerender({ typed });
    await wait(100);
  }
  expect(asked()).toEqual([null]);
  await wait(199);
  expect(asked()).toEqual([null]);
  await wait(1);
  expect(asked()).toEqual([null, "فستان"]);
});

it("asks nothing new for one letter", async () => {
  const { rerender, result } = open("");
  await answer("");
  rerender({ typed: "ف" });
  await wait(1000);
  expect(network).toHaveBeenCalledTimes(1);
  expect(result.current).toMatchObject({ settled: true, text: "" });
});

it("cancels the call of a text she has changed", async () => {
  const { rerender } = open("فستان");
  await wait(1);
  rerender({ typed: "عباية" });
  await wait(300);
  expect(asked()).toEqual(["فستان", "عباية"]);
  expect(network.mock.calls.map(([request]) => request.signal.aborted)).toEqual([true, false]);
});

it("keeps the previous answer until the next one is there", async () => {
  const { rerender, result } = open("فستان");
  await wait(1);
  await answer("فستان");
  expect(result.current).toMatchObject({ settled: true, text: "فستان" });

  rerender({ typed: "عباية" });
  expect(result.current.settled).toBe(false);
  await wait(300);
  expect(result.current.data?.categories[0]?.name).toBe("فستان");
  expect(result.current.settled).toBe(false);

  await answer("عباية");
  expect(result.current.data?.categories[0]?.name).toBe("عباية");
  expect(result.current).toMatchObject({ settled: true, text: "عباية", failed: false });
});

it("says when the API refuses, and asks no more by itself", async () => {
  network.mockResolvedValue(
    Response.json({ code: "RATE_LIMITED", status: 429, title: "" }, { status: 429 }),
  );
  const { result } = open("فستان");
  await wait(10_000);
  expect(network).toHaveBeenCalledTimes(1);
  expect(result.current.failed).toBe(true);
});
