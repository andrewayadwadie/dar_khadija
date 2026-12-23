import { expect, it } from "vitest";
import { filtersPath, readFilters } from "./filters";

it("round-trips navigation filters and ignores search text in the address", () => {
  const filters = readFilters(
    new URLSearchParams(
      "status=Pending&late=1&from=2026-12-01&to=2026-12-23&governorateId=7&page=2&q=01001234567",
    ),
  );
  expect(filters).toEqual({
    status: "Pending",
    late: true,
    from: "2026-12-01",
    to: "2026-12-23",
    governorateId: 7,
    page: 2,
  });
  expect(filtersPath("/ar/orders", filters)).toBe(
    "/ar/orders?status=Pending&late=1&from=2026-12-01&to=2026-12-23&governorateId=7&page=2",
  );
});

it("discards invalid filters and dates", () => {
  expect(
    readFilters(
      new URLSearchParams(
        "status=Unknown&late=true&from=2026-02-31&to=2026-2-1&governorateId=-1&page=2.2",
      ),
    ),
  ).toEqual({ page: 1 });
  expect(filtersPath("/ar/orders", { page: 1 })).toBe("/ar/orders");
});
