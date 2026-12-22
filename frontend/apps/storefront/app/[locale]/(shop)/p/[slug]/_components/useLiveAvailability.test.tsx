import { QueryClient, QueryClientProvider, focusManager } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type { VariantRow } from "@/lib/variants";
import { useLiveAvailability } from "./useLiveAvailability";

const initial: VariantRow[] = [
  { id: 1, colorId: null, sizeId: 10, stock: "inStock" },
  { id: 2, colorId: null, sizeId: 11, stock: "inStock" },
];

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { refetchOnWindowFocus: false, retry: false } },
  });
  return renderHook(() => useLiveAvailability(42, "ar", initial), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
}

function availability(variants: unknown[]) {
  return Response.json({ options: { colors: [], sizes: [] }, variants });
}

afterEach(() => {
  focusManager.setFocused(undefined);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("starts with the server rows and replaces them with normalized live rows", async () => {
  const fetch = vi.fn<(request: Request) => Promise<Response>>().mockResolvedValueOnce(
    availability([
      { id: 1, colorId: null, sizeId: 10, inStock: true, lowStockCount: 2 },
      { id: 3, colorId: null, sizeId: 12, inStock: false },
      { id: 4, colorId: null, sizeId: 13, inStock: true },
    ]),
  );
  vi.stubGlobal("fetch", fetch);
  const { result } = setup();
  expect(result.current.variants).toBe(initial);
  await waitFor(() =>
    expect(result.current.variants).toEqual([
      { id: 1, colorId: null, sizeId: 10, stock: "low", lowStockCount: 2 },
      { id: 3, colorId: null, sizeId: 12, stock: "out" },
      { id: 4, colorId: null, sizeId: 13, stock: "inStock" },
    ]),
  );
  const url = new URL("/api/v1/products/42/variants/availability?lang=ar", window.location.origin);
  expect(fetch.mock.lastCall?.[0].url).toBe(url.href);
});

it("reuses a fresh result and refetches on focus once the result is 60 seconds old", async () => {
  const now = vi.spyOn(Date, "now").mockReturnValue(100_000);
  const fetch = vi
    .fn()
    .mockImplementationOnce(async () =>
      availability([{ id: 1, colorId: null, sizeId: 10, inStock: true }]),
    )
    .mockImplementationOnce(async () =>
      availability([{ id: 1, colorId: null, sizeId: 10, inStock: false }]),
    );
  vi.stubGlobal("fetch", fetch);
  const { result } = setup();
  await waitFor(() => expect(result.current.variants).toHaveLength(1));

  const focus = () => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  };
  now.mockReturnValue(159_999);
  await act(async () => focus());
  expect(fetch).toHaveBeenCalledTimes(1);

  now.mockReturnValue(160_000);
  await act(async () => focus());
  await waitFor(() => expect(result.current.variants[0]?.stock).toBe("out"));
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("keeps the last display on refresh failure and reports that no new rows were read", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(availability([{ id: 1, colorId: null, sizeId: 10, inStock: true }]))
      .mockRejectedValueOnce(new Error("Offline")),
  );
  const { result } = setup();
  await waitFor(() => expect(result.current.variants).toHaveLength(1));
  await act(async () => expect(await result.current.refreshAvailability()).toBeUndefined());
  expect(result.current.variants[0]?.stock).toBe("inStock");
});

it("starts a new display read after a refusal even when the first read is still pending", async () => {
  const fetch = vi
    .fn<(request: Request) => Promise<Response>>()
    .mockImplementationOnce(
      ({ signal }) =>
        new Promise((_, reject) => {
          signal.addEventListener("abort", () => reject(signal.reason), { once: true });
        }),
    )
    .mockImplementationOnce(async () =>
      availability([{ id: 1, colorId: null, sizeId: 10, inStock: false }]),
    );
  vi.stubGlobal("fetch", fetch);
  const { result } = setup();
  await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));

  await act(async () => {
    expect(await result.current.refreshAvailability()).toEqual([
      { id: 1, colorId: null, sizeId: 10, stock: "out" },
    ]);
  });
  expect(fetch.mock.calls[0]?.[0].signal.aborted).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(2);
});
