import { expect, test } from "vitest";
import { pagePattern } from "./problems";

test.each([
  ["/ar/orders/123", "/ar/orders/[id]"],
  ["/en/customers/45/orders", "/en/customers/[id]/orders"],
  ["/ar/settings/store/pages/about", "/ar/settings/store/pages/about"],
  ["/ar", "/ar"],
])("a problem on %s belongs to %s", (path, pattern) => expect(pagePattern(path)).toBe(pattern));
