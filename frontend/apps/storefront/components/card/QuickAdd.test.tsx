import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import en from "../../../../packages/i18n/src/messages/en.json";
import { ShopProvider, useCartCount } from "@/lib/shop/ShopProvider";
import { QuickAdd } from "./QuickAdd";

const simple: ComponentProps<typeof QuickAdd> = {
  id: 7,
  locale: "en",
  price: 500,
  inStock: true,
  hasVariants: false,
  defaultVariantId: 11,
  href: "/en/p/dress",
};
const available = {
  options: { colors: [], sizes: [] },
  variants: [{ id: 11, colorId: null, sizeId: null, inStock: true }],
};

function show(product = simple) {
  const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Count() {
    return <output aria-label="Bag count">{useCartCount()}</output>;
  }
  render(
    <NextIntlClientProvider messages={en} locale="en" timeZone="Africa/Cairo">
      <ShopProvider>
        <QueryClientProvider client={query}>
          <QuickAdd {...product} />
          <Count />
        </QueryClientProvider>
      </ShopProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("matchMedia", (media: string) => ({
    matches: media.includes("reduced-motion"),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

afterEach(() => vi.unstubAllGlobals());

/** The shop's API: availability answers in turn, and validate-add with the given statuses in turn. */
function api(availability: unknown[], verdicts: number[]) {
  const request = vi.fn<(input: Request) => Promise<Response>>(async (input) => {
    if (input.url.endsWith("/validate-add")) {
      const status = verdicts.shift() ?? 204;
      return status === 204
        ? new Response(null, { status })
        : Response.json(
            {
              title: "Refused",
              status,
              code: status === 409 ? "OUT_OF_STOCK" : "PRODUCT_NOT_FOUND",
              traceId: "t",
            },
            { status, headers: { "Content-Type": "application/problem+json" } },
          );
    }
    return Response.json(availability.length > 1 ? availability.shift() : availability[0]);
  });
  vi.stubGlobal("fetch", request);
  return request;
}

/** The body of the nth validate-add request. */
const validation = (request: ReturnType<typeof api>, index: number) => {
  const [sent] =
    request.mock.calls.filter(([input]) => input.url.endsWith("/validate-add"))[index] ?? [];
  if (!sent) throw new Error(`No validate-add request ${index}`);
  return sent.json();
};

it("asks the server and adds the default variant without opening a picker", async () => {
  const request = api([available], [204]);
  show();
  await userEvent.click(screen.getByRole("button", { name: "Add to bag" }));
  await waitFor(() => expect(screen.getByLabelText("Bag count")).toHaveTextContent("1"));
  expect(request).toHaveBeenCalledOnce();
  expect(await validation(request, 0)).toEqual({ variantId: 11, lineQuantity: 1 });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.querySelector("[data-cart-flight]")).toBeNull();
});

it("shows the Notify me link when the product is sold out", () => {
  show({ ...simple, inStock: false });
  expect(screen.getByRole("link", { name: "Notify me" })).toHaveAttribute("href", "/en/p/dress");
});

it("opens with the available sizes and updates them after a stock change before add", async () => {
  const options = {
    colors: [],
    sizes: [
      { id: 1, code: "S", available: true },
      { id: 2, code: "M", available: false },
    ],
  };
  const variant = { id: 11, colorId: null, sizeId: 1, inStock: true };
  api(
    [
      { options, variants: [variant] },
      {
        options: {
          ...options,
          sizes: options.sizes.map((size) => ({ ...size, available: false })),
        },
        variants: [{ ...variant, inStock: false }],
      },
    ],
    [409],
  );
  show({ ...simple, hasVariants: true, defaultVariantId: null });
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Add to bag" }));
  const small = await screen.findByRole("radio", { name: "S" });
  const add = screen.getByRole("button", { name: "Add" });
  expect(add).toBeDisabled();
  expect(screen.getByRole("radio", { name: /M/ })).toBeDisabled();
  await user.click(small);
  expect(add).toBeEnabled();
  await user.click(add);
  expect(await screen.findByText("That option just sold out")).toBeVisible();
  expect(small).toBeDisabled();
  expect(screen.getByLabelText("Bag count")).toHaveTextContent("0");
});

it("counts what is in the bag and explains a refused line without a stock number", async () => {
  const request = api([available], [204, 409]);
  show();
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Add to bag" }));
  await waitFor(() => expect(screen.getByLabelText("Bag count")).toHaveTextContent("1"));
  await user.click(screen.getByRole("button", { name: "Add to bag" }));
  expect(
    await screen.findByText("Your bag already has the most of this option we can add"),
  ).toBeVisible();
  expect(screen.getByLabelText("Bag count")).toHaveTextContent("1");
  expect(await validation(request, 1)).toEqual({ variantId: 11, lineQuantity: 2 });
});

it("keeps the bag unchanged and offers a retry message when the check cannot be made", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))),
  );
  show();
  await userEvent.click(screen.getByRole("button", { name: "Add to bag" }));
  expect(await screen.findByText("Could not check availability. Try again")).toBeVisible();
  expect(screen.getByLabelText("Bag count")).toHaveTextContent("0");
});

it("uses an always visible icon button on touch devices", () => {
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  show();
  expect(screen.getByRole("button", { name: "Add to bag" })).toHaveClass("size-9");
});
