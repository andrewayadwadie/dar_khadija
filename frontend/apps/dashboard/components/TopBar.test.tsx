import { fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { showOrders } from "@/app/[locale]/(admin)/orders/test-providers";
import { SearchTextProvider, useSearchText } from "@/lib/search-text";
import { TopBar } from "./TopBar";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  usePathname: () => "/ar",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("./AdminMenu", () => ({ AdminMenu: () => null }));
vi.mock("./MenuDrawer", () => ({ MenuDrawer: () => null }));
function Echo() {
  return <output>{useSearchText().text}</output>;
}
it("posts no form values to the address, even before hydration, and submits into memory", () => {
  showOrders(
    <SearchTextProvider>
      <TopBar />
      <Echo />
    </SearchTextProvider>,
    async () => Response.json({}),
  );
  const field = screen.getByRole("searchbox");
  expect(field).not.toHaveAttribute("name");
  fireEvent.change(field, { target: { value: "01012345678" } });
  fireEvent.submit(screen.getByRole("search"));
  expect(push).toHaveBeenCalledWith("/ar/search");
  expect(screen.getByText("01012345678")).toHaveTextContent("01012345678");
});
