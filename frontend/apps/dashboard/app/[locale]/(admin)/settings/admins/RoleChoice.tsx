"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import { type Role, roles } from "@/components/RoleBadge";

const texts = { Owner: "ownerText", Manager: "managerText", OrdersStaff: "staffText" } as const;

export function RoleChoice({ value, onChange }: { value: Role; onChange: (role: Role) => void }) {
  const t = useTranslations("dashboard");
  const name = useId();

  return (
    <fieldset className="grid gap-2.5">
      <legend className="mb-1.5 text-label text-ink">{t("admins.role")}</legend>
      {roles.map((role) => (
        <label
          key={role}
          className="relative flex cursor-pointer items-start gap-3 rounded-sm border-[1.5px] border-line-strong px-4 py-3.5 transition-colors hover:bg-surface-sunken has-checked:border-secondary has-checked:bg-surface-sunken has-checked:ring-1 has-checked:ring-secondary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
        >
          <input
            type="radio"
            name={name}
            value={role}
            checked={role === value}
            onChange={() => onChange(role)}
            aria-labelledby={`${name}-${role}`}
            aria-describedby={`${name}-${role}-text`}
            className="peer mt-0.5 grid size-5 flex-none cursor-pointer appearance-none place-items-center rounded-full border-2 border-line-strong outline-none before:size-2.5 before:rounded-full before:content-[''] checked:border-secondary checked:before:bg-secondary"
          />
          <span className="grid">
            <span id={`${name}-${role}`} className="text-label text-ink">
              {t(`roles.${role}`)}
            </span>
            <span id={`${name}-${role}-text`} className="text-body-sm text-ink-muted">
              {t(`admins.form.${texts[role]}`)}
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
