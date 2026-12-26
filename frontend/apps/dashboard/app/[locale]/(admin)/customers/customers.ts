import type { components } from "@dar-khadija/api-client";

type Schemas = components["schemas"];
export type CustomerRow = Schemas["AdminCustomerRow"];
/** What everyone who works on orders may see of her. */
export type Customer = Schemas["AdminCustomerView"];
/** What only the Owner and Managers may see of her. */
export type CustomerDetails = Schemas["AdminCustomerDetails"];

export const CUSTOMER = "/api/v1/admin/customers/{id}";
export const DETAILS = "/api/v1/admin/customers/{id}/details";
/** Begins the key of every list. What she looks for is never part of a key: it is a name, a phone or an email. */
export const LISTS = "dashboard-customers";

export const NOT_FOUND = "CUSTOMER_NOT_FOUND";
/** A colleague blocked or unblocked her first. */
export const CHANGED = "CUSTOMER_BLOCK_CHANGED";
