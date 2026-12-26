"use client";

import { usePermissions } from "@/lib/auth/use-permissions";
import { CustomerFinder } from "./CustomerFinder";
import { CustomerList } from "./CustomerList";

/** Order staff look for one customer at a time: only the Owner and Managers may read the whole list. */
export function Customers() {
  const { admin, can } = usePermissions();
  if (!admin) return null;
  return can("customers.full") ? <CustomerList /> : <CustomerFinder />;
}
