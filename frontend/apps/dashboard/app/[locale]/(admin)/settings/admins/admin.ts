import type { components } from "@dar-khadija/api-client";

export type Admin = components["schemas"]["AdminDetails"];

export const statuses = ["active", "waiting", "suspended"] as const;
export type Status = (typeof statuses)[number];

export function statusOf({ isActive, mustChangePassword }: Admin): Status {
  if (!isActive) return "suspended";
  return mustChangePassword ? "waiting" : "active";
}

/** The API refuses to suspend her or to change her role; the form says so before she tries. */
export const isLastOwner = (admin: Admin, admins: Admin[]) =>
  admin.role === "Owner" &&
  admin.isActive &&
  !admins.some(({ id, role, isActive }) => id !== admin.id && role === "Owner" && isActive);
