"use client";

import type { components } from "@dar-khadija/api-client";
import { Badge, type BadgeProps } from "@dar-khadija/ui";
import { useTranslations } from "next-intl";

export type Role = components["schemas"]["AdminRole"];

export const roles: Role[] = ["Owner", "Manager", "OrdersStaff"];

const tones: Record<Role, BadgeProps["tone"]> = {
  Owner: "brand",
  Manager: "new",
  OrdersStaff: "neutral",
};

export function RoleBadge({ role }: { role: Role }) {
  const t = useTranslations("dashboard.roles");
  return <Badge tone={tones[role]}>{t(role)}</Badge>;
}

export function TwoFactorBadge({ enabled }: { enabled: boolean }) {
  const t = useTranslations("dashboard.twoFactor");
  return <Badge tone={enabled ? "success" : "neutral"}>{t(enabled ? "on" : "off")}</Badge>;
}
