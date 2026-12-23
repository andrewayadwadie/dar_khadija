import type { components } from "@dar-khadija/api-client";
import type { Status } from "../filters";

export type Address = components["schemas"]["AddressInput"];
export type NextStatus = Exclude<Status, "Pending" | "Returned">;
export const staffReasons = [
  "NoAnswer",
  "CustomerAsked",
  "OutOfStock",
  "Suspicious",
  "StaffOther",
] as const;
export type StaffReason = (typeof staffReasons)[number];

export type Order = components["schemas"]["AdminOrderView"];

export const orderPath = "/api/v1/admin/orders/{id}";

export function orderRequest(id: number) {
  return { params: { path: { id } } };
}

export interface WriteResult {
  saved: (order: Order) => void;
  reload: () => Promise<void>;
}

export const MAX_NOTE = 300;
